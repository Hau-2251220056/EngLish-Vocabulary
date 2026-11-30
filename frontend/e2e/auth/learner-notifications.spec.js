import { expect, test } from "@playwright/test";
import { setTimeout as delay } from "node:timers/promises";
import { deferredResponse, installAuthApiMock, publicAdmin, publicUser, responses } from "./fixtures/auth-api.js";

test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

const root = "/api/users/me/notifications";
const bell = (page) => page.getByRole("button", { name: /^Thông báo,/ });
const panel = (page) => page.getByRole("region", { name: "Thông báo", exact: true });
const inboxList = (page) => panel(page).getByRole("region", { name: "Danh sách thông báo" });
const readAll = (page) => panel(page).getByRole("button", { name: "Đánh dấu tất cả đã đọc" });
const occurred_at = "2026-11-26T00:00:00Z";
const reminder = { id: "review", type: "REVIEW_DUE", payload: { due_count: 1234 }, occurred_at, read_at: null };
const reviewAction = (page) => panel(page).getByRole("button", { name: "Ôn tập ngay →" });
const entries = Array.from({ length: 12 }, (_, index) => {
  const type = ["STREAK_INTERRUPTED", "STREAK_MILESTONE", "VOCABULARY_MILESTONE"][index % 3];
  const milestones = type === "STREAK_MILESTONE" ? [3, 7, 14, 30] : [25, 50, 100, 250];
  const threshold = milestones[Math.floor(index / 3)];
  const payload = type === "STREAK_INTERRUPTED" ? {} : type === "STREAK_MILESTONE" ? { days: threshold } : { started: threshold };
  return { id: String(index), type, payload, occurred_at, read_at: null };
});

async function installInbox(page, { role = publicUser, rows = entries, initialCount = null, auth = {}, projectReviewDue = false } = {}) {
  await page.route("**/api/**", (route) => route.abort());
  await installAuthApiMock(page, { "/api/auth/me": responses.currentUser(role), ...auth });
  const items = rows.map((item) => ({ ...item }));
  const calls = [];
  const faults = { refresh: false, list: false, read: false, gate: null, readGate: null, listGate: null };
  await page.route((url) => url.pathname.startsWith(root), async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const headers = request.headers();
    const reviewDue = headers["x-elvocab-review-due"];
    const suffix = url.pathname.slice(root.length);
    calls.push({ method, suffix, limit: url.searchParams.get("limit"), reviewDue, mutationOrigin: headers["x-elvocab-notification"] });
    if (suffix === "/refresh" && faults.gate) {
      await (typeof faults.gate === "function" ? faults.gate() : faults.gate);
    }
    if (method === "PATCH" && faults.readGate) await faults.readGate;
    if (method === "GET" && faults.listGate) await faults.listGate;
    if ((suffix === "/refresh" && faults.refresh) || (method === "GET" && faults.list)
      || ((method === "PATCH" || suffix === "/read-all") && faults.read)) {
      return route.fulfill({ status: 503, json: { success: false } });
    }
    if (projectReviewDue && suffix === "/refresh" && reviewDue === "1" && !items.some(({ id }) => id === reminder.id)) {
      items.unshift({ ...reminder });
    }
    const visible = items.filter((item) => item.type !== "REVIEW_DUE" || reviewDue === "1");
    const count = () => initialCount ?? visible.filter((item) => !item.read_at).length;
    let data;
    if (method === "PATCH") {
      const item = visible.find((row) => row.id === suffix.split("/")[1]);
      if (!item) return route.fulfill({ status: 404, json: { success: false } });
      item.read_at ??= occurred_at;
      data = { id: item.id, read_at: item.read_at, unread_count: count() };
    } else if (suffix === "/read-all") {
      for (const item of visible) item.read_at ??= occurred_at;
      data = { read_at: occurred_at, unread_count: count() };
    } else {
      const offset = Number(url.searchParams.get("cursor") ?? 0);
      const end = offset + Number(url.searchParams.get("limit") ?? 3);
      const has_more = visible.length > end;
      data = { items: visible.slice(offset, end), unread_count: count(), has_more, next_cursor: has_more ? String(end) : null };
    }
    await route.fulfill({ json: { success: true, data } });
  });
  return { calls, faults, items };
}

test("capable refresh adds a reminder without changing legacy client counts, pages or read actions", async ({ page }) => {
  const { calls, faults, items } = await installInbox(page, { rows: entries.slice(0, 4), projectReviewDue: true });
  const gate = deferredResponse();
  faults.gate = gate.promise;
  const unrelated = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/") && !pathname.startsWith(root)) unrelated.push(request.headers()["x-elvocab-review-due"]);
  });
  const legacy = (suffix = "", method = "GET") => page.evaluate(async ({ url, method }) => {
    const response = await fetch(url, { method, headers: method === "GET" ? {} : { "X-ELVocab-Notification": "1" } });
    return { status: response.status, ...await response.json() };
  }, { url: root + suffix, method });

  await page.goto("/dashboard");
  const before = await legacy();
  expect(before.status).toBe(200);
  expect(before.data.unread_count).toBe(4);
  expect(items.some(({ type }) => type === "REVIEW_DUE")).toBe(false);
  gate.resolve();
  await expect(bell(page)).toHaveAccessibleName("Thông báo, 5 chưa đọc");
  expect(await legacy()).toEqual(before);
  const tail = await legacy(`?cursor=${before.data.next_cursor}`);
  expect(tail.data.items.map(({ id }) => id)).toEqual(["3"]);
  expect(tail.data.unread_count).toBe(4);
  expect((await legacy("/review/read", "PATCH")).status).toBe(404);
  expect((await legacy("/read-all", "POST")).data.unread_count).toBe(0);
  expect(items.find(({ type }) => type === "REVIEW_DUE").read_at).toBeNull();
  expect(calls.find(({ suffix }) => suffix === "/refresh")).toMatchObject({ reviewDue: "1", mutationOrigin: "1" });
  expect(unrelated.length).toBeGreaterThan(0);
  expect(unrelated.every((value) => value === undefined)).toBe(true);
  await bell(page).click();
  await expect(reviewAction(page)).toBeVisible();
});

test("refresh deadline accepts a response beyond eight seconds and coalesces repeated opens", async ({ page }) => {
  const { calls, faults } = await installInbox(page, { rows: [reminder] });
  faults.gate = () => delay(8_600);
  await page.goto("/dashboard");
  await bell(page).click();
  await expect(panel(page).getByRole("status", { name: "Đang tải thông báo" })).toBeVisible();
  await bell(page).click();
  await bell(page).click();
  await expect(reviewAction(page)).toBeEnabled({ timeout: 13_000 });
  expect(calls.filter(({ suffix }) => suffix === "/refresh")).toHaveLength(1);
  await expect(bell(page)).toHaveAccessibleName("Thông báo, 1 chưa đọc");
});

test("refresh deadline preserves loaded rows, allows retry and ignores the timed-out response", async ({ page }) => {
  await installInbox(page, { rows: [reminder] });
  const late = deferredResponse();
  const settled = deferredResponse();
  let count = 0;
  await page.route(`**${root}/refresh?*`, async (route) => {
    const attempt = ++count;
    const row = { ...reminder, payload: { due_count: [4, 99, 6][attempt - 1] } };
    if (attempt === 2) await late.response;
    try {
      await route.fulfill({ json: { success: true, data: {
        items: [row], unread_count: 1, has_more: false, next_cursor: null,
      } } });
    } catch (error) {
      if (attempt !== 2) throw error;
    } finally {
      if (attempt === 2) settled.resolve();
    }
  });
  try {
    await page.goto("/dashboard");
    await bell(page).click();
    await expect(panel(page).getByText(/Bạn có 4 từ/)).toBeVisible();
    await bell(page).click();
    await page.evaluate(() => window.dispatchEvent(new Event("elvocab:learner-notifications-stale")));
    await bell(page).click();
    await expect(panel(page).getByText("Không thể làm mới.")).toBeVisible({ timeout: 14_000 });
    await expect(panel(page).getByText(/Bạn có 4 từ/)).toBeVisible();
    expect(count).toBe(2);
    await panel(page).getByRole("button", { name: "Thử lại" }).click();
    await expect(panel(page).getByText(/Bạn có 6 từ/)).toBeVisible();
    late.resolve();
    await settled.response;
    await expect(panel(page).getByText(/Bạn có 6 từ/)).toBeVisible();
    await expect(panel(page).getByText(/Bạn có 99 từ/)).toHaveCount(0);
    expect(count).toBe(3);
  } finally {
    late.resolve();
  }
});

test("notification cache isolates an account after logout and login", async ({ page }) => {
  const nextUser = { ...publicUser, id: "user-2", email: "second@example.com", display_name: "Second Learner" };
  const { items, faults } = await installInbox(page, {
    rows: [reminder, entries[1]],
    auth: { "/api/auth/login": responses.login(nextUser), "/api/auth/logout": responses.noContent() },
  });
  let streak = 6;
  await page.route("**/api/users/me/streak", (route) => route.fulfill({ json: { success: true, data: {
    current_streak: streak, completed_today: false, last_qualified_date: "2026-11-26",
    timezone: "Asia/Ho_Chi_Minh", evaluated_at: occurred_at,
  } } }));
  const milestone = panel(page).getByRole("listitem").filter({ hasText: "Cột mốc chuỗi học" });
  await page.goto("/dashboard");
  await bell(page).click();
  await expect(reviewAction(page)).toBeEnabled();
  await expect(milestone.locator(".lucide-flame")).toHaveCSS("color", "rgb(249, 115, 22)");
  await bell(page).click();
  await page.getByRole("button", { name: /^Mở menu tài khoản/ }).click();
  await page.locator(".authenticated-account-dropdown").getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/login$/);
  const pending = deferredResponse();
  faults.gate = pending.response;
  streak = 0;
  items.splice(0, items.length, { ...reminder, payload: { due_count: 2 } }, entries[1]);
  try {
    await page.getByLabel("Email").fill(nextUser.email);
    await page.getByLabel("Mật khẩu", { exact: true }).fill("synthetic-password");
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await bell(page).click();
    await expect(panel(page).getByRole("status", { name: "Đang tải thông báo" })).toBeVisible();
    await expect(panel(page).getByText(/Bạn có/)).toHaveCount(0);
  } finally {
    pending.resolve();
  }
  await expect(panel(page).getByText(/Bạn có 2 từ/)).toBeVisible();
  await expect(milestone.locator(".lucide-flame")).toHaveCSS("color", "rgb(148, 163, 184)");
});

async function mockReviewCenter(page) {
  const sessionRequests = [];
  await page.route("**/api/learning/review/sessions", (route) => {
    sessionRequests.push(route.request().method());
    return route.abort();
  });
  await page.route("**/api/learning/review/center", (route) => route.fulfill({
    json: { success: true, data: {
      evaluated_at: occurred_at, due_count: 0, has_due_items: false,
      has_review_data: true, nearest_future_review_at: null, sets: [],
    } },
  }));
  return sessionRequests;
}

test("review CTA waits for one read, stays open on failure and navigates after a keyboard retry", async ({ page }) => {
  const { calls, faults } = await installInbox(page, { rows: [reminder, ...entries] });
  const sessionRequests = await mockReviewCenter(page);
  await page.goto("/dashboard");
  await bell(page).click();
  await expect(panel(page).getByText("Nhắc nhở ôn tập", { exact: false })).toBeVisible();
  const formattedCount = new Intl.NumberFormat("vi").format(reminder.payload.due_count);
  await expect(panel(page).getByText(`Bạn có ${formattedCount} từ vựng đến hạn ôn tập hôm nay.`)).toBeVisible();
  await expect(panel(page).locator(".lucide-rotate-ccw")).toHaveCount(1);
  await expect(reviewAction(page)).toBeEnabled();
  let release;
  faults.read = true;
  faults.readGate = new Promise((resolve) => { release = resolve; });
  try {
    await reviewAction(page).press("Enter");
    await expect(reviewAction(page)).toBeDisabled();
    await reviewAction(page).press("Space");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(panel(page)).toBeVisible();
    expect(calls.filter(({ method }) => method === "PATCH")).toHaveLength(1);
  } finally {
    release();
  }
  await expect(panel(page).getByText(/Không thể đánh dấu/)).toBeVisible();
  await expect(reviewAction(page)).toBeFocused();
  faults.read = false;
  await reviewAction(page).press("Enter");
  await expect(page).toHaveURL(/\/review$/);
  await expect(panel(page)).toBeHidden();
  await expect(page.getByText("Hiện không có từ đến hạn")).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName("Thông báo, 12 chưa đọc");
  expect(calls.filter(({ method }) => method === "PATCH")).toHaveLength(2);
  expect(sessionRequests).toEqual([]);
});

test("a read reminder navigates without a mutation and Escape restores bell focus", async ({ page }) => {
  const { calls } = await installInbox(page, { rows: [{ ...reminder, read_at: occurred_at }] });
  const sessionRequests = await mockReviewCenter(page);
  await page.goto("/dashboard");
  await bell(page).press("Enter");
  await expect(reviewAction(page)).toBeEnabled();
  await reviewAction(page).focus();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeHidden();
  await expect(bell(page)).toBeFocused();
  await bell(page).press("Enter");
  await reviewAction(page).press("Enter");
  await expect(page).toHaveURL(/\/review$/);
  expect(calls.filter(({ method }) => method === "PATCH")).toHaveLength(0);
  expect(sessionRequests).toEqual([]);
});

test("a resolved reminder returning 404 revalidates the badge and returns focus within the open popover", async ({ page }) => {
  const { calls, items } = await installInbox(page, { rows: [reminder] });
  await page.goto("/dashboard");
  await bell(page).click();
  await expect(reviewAction(page)).toBeEnabled();
  items.pop();
  await reviewAction(page).press("Enter");
  await expect(reviewAction(page)).toHaveCount(0);
  await expect(bell(page)).toHaveAccessibleName("Thông báo, 0 chưa đọc");
  await expect(panel(page).getByRole("button", { name: "Đóng thông báo" })).toBeFocused();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(calls.filter(({ suffix }) => suffix === "/refresh")).toHaveLength(2);
});

for (const [width, height] of [[320, 720], [375, 720], [768, 720], [1023, 720], [1024, 720], [1440, 720], [667, 375]]) {
  test(`review reminder fits the inbox at ${width}x${height}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await installInbox(page, { rows: [{ ...reminder, payload: { due_count: 123456789 } }, ...entries.slice(0, 3)] });
    await page.goto("/dashboard");
    await bell(page).click();
    await expect(reviewAction(page)).toBeEnabled();
    const box = await panel(page).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const copy = panel(page).getByText(/Bạn có .* từ vựng đến hạn ôn tập hôm nay/);
    const fitsCopy = await copy.evaluate((element) => element.scrollWidth <= element.clientWidth);
    expect(fitsCopy).toBe(true);
    const cta = await reviewAction(page).boundingBox();
    expect(cta.height).toBeGreaterThanOrEqual(44);
    expect(cta.x + cta.width).toBeLessThanOrEqual(box.x + box.width);
    const meta = panel(page).locator(".learner-notification-item-meta").first();
    const stamp = await meta.locator("time").boundingBox();
    const row = await meta.boundingBox();
    expect(stamp.x).toBeCloseTo(row.x, 0);
    expect(cta.x + cta.width).toBeCloseTo(row.x + row.width, 0);
    await expect(panel(page).locator(".lucide-rotate-ccw")).toHaveCSS("color", "rgb(2, 132, 199)");
    const interrupted = panel(page).getByRole("listitem").filter({ hasText: "Chuỗi học đã gián đoạn" });
    await expect(interrupted.getByText("Đừng nản lòng! Hãy học một chút hôm nay để bắt đầu chuỗi mới nhé.")).toHaveCount(1);
    await expect(interrupted.locator(".lucide-flame")).toHaveCSS("color", "rgb(148, 163, 184)");
    const icons = panel(page).locator(".learner-notification-icon");
    for (const icon of await icons.all()) {
      await expect(icon).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    }
    if (width === 320 || width === 1440) {
      await expect(panel(page).locator(".lucide-book-open")).toHaveCSS("color", "rgb(2, 132, 199)");
      await page.screenshot({ path: testInfo.outputPath(`review-reminder-${width}.png`) });
    }
  });
}

for (const width of [320, 390, 768, 1440]) {
  test(`learner inbox placement and viewport constraints at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 720 });
    await installInbox(page, { rows: entries.slice(0, 3) });
    await page.goto("/dashboard");
    const avatar = page.getByRole("button", { name: /^Mở menu tài khoản/ });
    if (width < 1024) {
      await expect(avatar).toBeHidden();
      await expect(page.getByRole("button", { name: "Mở điều hướng" })).toBeVisible();
    } else {
      await expect(avatar).toBeVisible();
      expect((await bell(page).boundingBox()).x < (await avatar.boundingBox()).x).toBe(true);
    }
    expect((await bell(page).boundingBox()).width).toBeGreaterThanOrEqual(44);
    await bell(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(panel(page).getByRole("listitem")).toHaveCount(3);
    const list = panel(page).locator(".learner-notification-list");
    expect(await list.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
    const box = await panel(page).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(720);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 320 || width === 1440) {
      await page.screenshot({ path: testInfo.outputPath(`inbox-${width}.png`) });
    }
    const close = panel(page).getByRole("button", { name: "Đóng thông báo" });
    await expect(close).toBeFocused();
    await expect(close).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(close).toHaveCSS("border-top-width", "0px");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await expect(close).toHaveCSS("outline-style", "solid");
    const closeBox = await close.boundingBox();
    expect(closeBox.width).toBeGreaterThanOrEqual(44);
    expect(closeBox.height).toBeGreaterThanOrEqual(44);
    await expect(panel(page).getByRole("button", { name: "Xem thêm" })).toHaveCount(0);
    await expect(close).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toBeHidden();
    await expect(bell(page)).toBeFocused();
  });
}

test("read one, preserve cached pages, append three and mark unloaded items read", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 300 });
  const { calls } = await installInbox(page);
  await page.goto("/dashboard");
  await expect(bell(page)).toHaveAccessibleName("Thông báo, 12 chưa đọc");
  await bell(page).click();
  await expect(panel(page).getByRole("listitem")).toHaveCount(3);
  expect(calls.filter((call) => call.method === "PATCH")).toHaveLength(0);
  const first = panel(page).getByRole("listitem").first().getByRole("button");
  await first.click();
  await expect(first).toHaveAccessibleName(/đã đọc/);
  await expect(bell(page)).toHaveAccessibleName("Thông báo, 11 chưa đọc");
  await inboxList(page).press("End");
  await expect(panel(page).getByRole("listitem")).toHaveCount(6);
  await panel(page).getByRole("button", { name: "Đóng thông báo" }).press("Enter");
  await expect(bell(page)).toBeFocused();
  await bell(page).click();
  await expect(panel(page).getByRole("listitem")).toHaveCount(6);
  await readAll(page).click();
  await expect(readAll(page)).toBeDisabled();
  await expect(bell(page)).toHaveAccessibleName("Thông báo, 0 chưa đọc");
  await expect(page.locator(".learner-notification-badge")).toHaveCount(0);
  await inboxList(page).press("End");
  await expect(panel(page).getByRole("listitem")).toHaveCount(9);
  await inboxList(page).press("End");
  await expect(panel(page).getByRole("listitem")).toHaveCount(12);
  await expect(panel(page).getByRole("button", { name: "Xem thêm" })).toHaveCount(0);
  await expect(panel(page).getByRole("button", { name: /chưa đọc/ })).toHaveCount(0);
  expect(calls.filter((call) => call.method === "PATCH")).toHaveLength(1);
  expect(calls.filter((call) => ["/refresh", ""].includes(call.suffix)).every((call) => call.limit === "3")).toBe(true);
  expect(calls.some(({ method }) => method === "GET")).toBe(true);
  expect(calls.some(({ suffix }) => suffix === "/read-all")).toBe(true);
  expect(calls.every(({ reviewDue }) => reviewDue === "1")).toBe(true);
  expect(calls.filter(({ method }) => method !== "GET").every(({ mutationOrigin }) => mutationOrigin === "1")).toBe(true);
  await page.locator("header").getByRole("link", { name: "Về trang chủ ELVocab" }).dispatchEvent("pointerdown");
  await expect(panel(page)).toBeHidden();
});

test("loading, unknown, empty, failure and retry states are content safe", async ({ page }) => {
  const { faults } = await installInbox(page, { rows: [] });
  let release;
  faults.gate = new Promise((resolve) => { release = resolve; });
  faults.refresh = true;
  await page.goto("/dashboard");
  try {
    await bell(page).click();
    await expect(bell(page)).toHaveAccessibleName(/chưa có dữ liệu/);
    await expect(panel(page).getByRole("status", { name: "Đang tải thông báo" })).toBeVisible();
    await expect(panel(page).locator(".learner-notification-skeleton > div")).toHaveCount(3);
  } finally { release(); }
  await expect(panel(page).getByText("Không thể tải thông báo.")).toBeVisible();
  faults.refresh = false;
  await panel(page).getByRole("button", { name: "Thử lại" }).click();
  await expect(panel(page).getByText("Chưa có thông báo.")).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Xem thêm" })).toHaveCount(0);
});

test("badge caps at 99+ and background, pagination and read failures preserve content", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 300 });
  const { calls, faults } = await installInbox(page, { initialCount: 104 });
  await page.goto("/dashboard");
  await expect(bell(page)).toHaveAccessibleName("Thông báo, 104 chưa đọc");
  await expect(page.locator(".learner-notification-badge")).toHaveText("99+");
  await bell(page).click();
  await expect(panel(page).getByRole("listitem")).toHaveCount(3);
  faults.read = true;
  await panel(page).getByRole("listitem").first().getByRole("button").click();
  await expect(panel(page).getByText(/Không thể đánh dấu/)).toBeVisible();
  faults.list = true;
  await inboxList(page).press("End");
  await expect(panel(page).getByText(/Không thể tải thêm/)).toBeVisible();
  await expect(panel(page).getByRole("listitem")).toHaveCount(3);
  await inboxList(page).press("End");
  expect(calls.filter(({ method }) => method === "GET")).toHaveLength(1);
  faults.refresh = true;
  await panel(page).getByRole("button", { name: "Đóng thông báo" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("elvocab:learner-notifications-stale")));
  await bell(page).click();
  await expect(panel(page).getByText("Không thể làm mới.")).toBeVisible();
  await expect(panel(page).getByRole("listitem")).toHaveCount(3);
  await expect(bell(page)).toHaveAccessibleName("Thông báo, 104 chưa đọc");
  faults.list = false;
  await panel(page).getByRole("button", { name: "Thử tải thêm" }).click();
  await expect(panel(page).getByRole("listitem")).toHaveCount(6);
});

test("underfilled mobile inbox loads one pending cursor, then scrolls independently of its header", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 650 });
  const { calls, faults } = await installInbox(page);
  const pending = deferredResponse();
  faults.listGate = pending.response;
  const pages = () => calls.filter(({ method }) => method === "GET").length;
  await page.goto("/dashboard");
  await bell(page).click();
  const list = inboxList(page);
  const header = panel(page).locator("header");
  const headerPosition = (await header.boundingBox()).y;
  try {
    await expect(panel(page).getByText("Đang tải thêm thông báo…")).toBeVisible();
    await expect(panel(page).getByRole("listitem")).toHaveCount(3);
    expect(await list.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    await list.dispatchEvent("scroll");
    await list.dispatchEvent("scroll");
    expect(pages()).toBe(1);
  } finally {
    pending.resolve();
  }
  await expect.poll(async () => panel(page).getByRole("listitem").count()).toBeGreaterThanOrEqual(6);
  await expect.poll(async () => list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await expect(panel(page).getByText("Đang tải thêm thông báo…")).toBeHidden();
  expect(await panel(page).getByRole("listitem").count()).toBeLessThan(12);
  await list.hover();
  await page.mouse.wheel(0, 1200);
  await expect.poll(async () => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect((await header.boundingBox()).y).toBeCloseTo(headerPosition, 0);
  await list.evaluate((el) => { el.scrollTop = 0; });
  const box = await list.boundingBox();
  const input = await page.context().newCDPSession(page);
  await input.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await input.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (const offset of [25, 55, 90, 125]) {
    await input.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - offset }] });
  }
  await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect((await header.boundingBox()).y).toBeCloseTo(headerPosition, 0);
});

test("ADMIN does not mount the learner inbox", async ({ page }) => {
  const { calls } = await installInbox(page, { role: publicAdmin });
  await page.goto("/admin/topics");
  await expect(bell(page)).toHaveCount(0);
  expect(calls).toHaveLength(0);
});

test("active learning focus routes do not mount the learner inbox", async ({ page }) => {
  const { calls } = await installInbox(page);
  await page.route("**/api/learning/sets/**", (route) => route.fulfill({
    status: 503, json: { success: false, error: { message: "Offline fixture." } },
  }));
  await page.goto("/learn/vocabulary-sets/demo-set");
  await expect(page.locator(".learning-focus-shell")).toBeVisible();
  await expect(bell(page)).toHaveCount(0);
  expect(calls).toHaveLength(0);
});

test.describe("balanced notification list gutters", () => {
  for (const { width, height, overflow } of [
    { width: 1440, height: 820, overflow: false },
    { width: 390, height: 540, overflow: true },
  ]) {
    test(`notification refinement balances the ${overflow ? "overflowing mobile" : "short desktop"} list`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height });
      const interruption = entries[0];
      await installInbox(page, { rows: [
        reminder,
        { ...interruption, id: "verified", payload: { lost_streak_days: 44 } },
        ...(overflow ? [
          { ...interruption, id: "legacy" },
          { ...interruption, id: "invalid", payload: { lost_streak_days: "9" } },
          ...entries.slice(1, 7),
        ] : []),
      ] });
      await page.goto("/dashboard");
      await bell(page).click();
      await expect(panel(page).getByText("Bạn đã mất chuỗi 44 ngày", { exact: false })).toHaveCount(1);
      await expect(panel(page).getByText("Chuỗi học đã gián đoạn", { exact: false })).toHaveCount(overflow ? 2 : 0);
      const list = inboxList(page);
      await expect.poll(() => list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(overflow);
      const layout = await list.evaluate((el) => {
        const panelBox = el.closest("section").getBoundingClientRect();
        const rows = [...el.querySelectorAll(".learner-notification-item")];
        const first = rows[0].getBoundingClientRect();
        const last = rows.at(-1).getBoundingClientRect();
        return { left: first.left - panelBox.left, right: panelBox.right - first.right,
          first: first.left, last: last.left, shifted: el.offsetWidth - el.clientWidth,
          thumb: getComputedStyle(el, "::-webkit-scrollbar-thumb").backgroundColor,
          track: getComputedStyle(el, "::-webkit-scrollbar-track").backgroundColor };
      });
      expect(layout.left).toBeCloseTo(layout.right, 0);
      expect(layout.first).toBeCloseTo(layout.last, 0);
      expect(layout.shifted).toBe(overflow ? 6 : 0);
      expect(layout.thumb).toBe("rgb(139, 189, 216)");
      expect(layout.track).toBe("rgb(237, 245, 250)");
      const cta = await reviewAction(page).boundingBox();
      expect(cta.height).toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: testInfo.outputPath(`prompt358-r1-${overflow ? "mobile-scrollbar" : "desktop-short"}.png`) });
      if (overflow) {
        const header = panel(page).locator("header");
        const top = (await header.boundingBox()).y;
        await list.press("End");
        await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
        expect((await header.boundingBox()).y).toBeCloseTo(top, 0);
      }
    });
  }
});

test.describe("compact notification viewport", () => {
  for (const count of [1, 2, 3]) {
    test(`compact desktop list fits ${count} standard notifications`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 820 });
      await installInbox(page, { rows: entries.slice(0, count) });
      await page.goto("/dashboard");
      await bell(page).click();
      const list = inboxList(page);
      const rows = list.getByRole("listitem");
      await expect(rows).toHaveCount(count);
      await expect(rows.last()).toBeInViewport({ ratio: 1 });
      const size = await list.evaluate((el) => ({
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        scrollTop: el.scrollTop,
        scrollbarWidth: el.offsetWidth - el.clientWidth,
      }));
      expect(size.scrollHeight).toBe(size.clientHeight);
      expect(size.clientHeight).toBeLessThanOrEqual(320);
      if (count < 3) expect(size.clientHeight).toBeLessThan(260);
      expect(size.scrollTop).toBe(0);
      expect(size.scrollbarWidth).toBe(0);
      console.log(JSON.stringify({ viewport: "desktop", count, ...size }));
    });
  }

  for (const { name, width, height, count } of [
    { name: "desktop", width: 1440, height: 820, count: 4 },
    { name: "desktop", width: 1440, height: 820, count: 6 },
    { name: "mobile", width: 390, height: 540, count: 6 },
    { name: "landscape", width: 667, height: 300, count: 6 },
  ]) {
    test(`compact ${name} list scrolls through ${count} notifications`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height });
      await installInbox(page, { rows: entries.slice(0, count) });
      await page.goto("/dashboard");
      await bell(page).click();
      const list = inboxList(page);
      const rows = list.getByRole("listitem");
      await expect(rows).toHaveCount(name === "landscape" ? 3 : count);
      await expect(rows.nth(2)).toBeAttached();
      const header = panel(page).locator("header");
      const measure = () => list.evaluate((el) => {
        const pane = el.closest("section");
        const panelBox = pane.getBoundingClientRect();
        const row = el.querySelector(".learner-notification-item").getBoundingClientRect();
        return {
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          scrollTop: el.scrollTop,
          scrollbarWidth: el.offsetWidth - el.clientWidth,
          leftInset: row.left - panelBox.left,
          rightInset: panelBox.right - row.right,
          thumb: getComputedStyle(el, "::-webkit-scrollbar-thumb").backgroundColor,
          track: getComputedStyle(el, "::-webkit-scrollbar-track").backgroundColor,
        };
      });
      const before = await measure();
      expect(before.scrollHeight).toBeGreaterThan(before.clientHeight);
      expect(before.clientHeight).toBeLessThanOrEqual(320);
      if (name === "desktop") expect(before.clientHeight).toBeGreaterThanOrEqual(310);
      if (name === "landscape") expect(before.clientHeight).toBeLessThan(300);
      expect(before.scrollTop).toBe(0);
      expect(before.scrollbarWidth).toBe(6);
      expect(before.leftInset).toBeCloseTo(before.rightInset, 0);
      expect(before.thumb).toBe("rgb(139, 189, 216)");
      expect(before.track).toBe("rgb(237, 245, 250)");
      const headerTop = (await header.boundingBox()).y;
      if (name !== "landscape") await expect(rows.last()).not.toBeInViewport({ ratio: 1 });
      if (count === 6 && name !== "landscape") {
        await page.screenshot({ path: testInfo.outputPath(`prompt358-r2-${name}.png`) });
      }
      await list.press("End");
      await expect(rows).toHaveCount(count);
      if (name === "landscape") await list.press("End");
      await expect(rows.last()).toBeInViewport({ ratio: 1 });
      expect((await header.boundingBox()).y).toBeCloseTo(headerTop, 0);
      const after = await measure();
      expect(after.scrollTop).toBeGreaterThan(before.scrollTop);
      console.log(JSON.stringify({ viewport: name, count, before, after }));
    });
  }
});
