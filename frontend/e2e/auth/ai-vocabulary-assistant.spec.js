import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { deferredResponse, installAuthApiMock, publicUser, responses } from "./fixtures/auth-api.js";

const SET = "10000000-0000-4000-8000-000000000001";
const SESSION = "20000000-0000-4000-8000-000000000001";
const id = (n) => `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const NOW = "2026-11-27T00:00:00.000Z";
const learner = { ...publicUser, capabilities: { ai_vocabulary_assistant: true } };
const answer = { usage: { contexts: ["Dùng trong giao tiếp."], confusables: [], common_errors: [] }, expansion: { collocations: ["sample phrase"], examples: [{ en: "An example.", vi: "Một ví dụ." }] }, memory: { tip: "Ghi nhớ qua ví dụ." } };
const success = (data, status = 200) => ({ status, json: { success: true, data } });

async function mock(page, {
  getUser = () => learner, eligible = true, respond = () => success(answer),
  readDue = () => [id(1), id(2)], nextSessionId = () => SESSION,
  authHandlers = {}, globalSession = (session, cards) => ({ session, cards }),
  rate = () => responses.error(500, "UNEXPECTED_MUTATION", "No writes expected."),
} = {}) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/**", (route) => route.fulfill(responses.error(404, "MOCK_NOT_CONFIGURED", "Missing test fixture.")));
  await installAuthApiMock(page, {
    "/api/auth/me": () => getUser() ? responses.currentUser(getUser()) : responses.guest(),
    ...authHandlers,
  });
  const requests = [];
  const writes = [];
  const creates = [];
  let session;
  let globalSnapshot;
  const cards = [1, 2].map((number) => ({
    id: id(number), position: number - 1, word: `word-${number}`, phonetic: null, pronunciation_url: null,
    meanings: [
      { id: id(20 + number), part_of_speech: "verb", meaning_vi: "nghĩa khác", cefr_level: "B1", examples: [] },
      { id: id(10 + number), part_of_speech: "long-part-of-speech-label-".repeat(5), meaning_vi: `nghĩa word-${number}`, cefr_level: "A1", ai_explanation_eligible: eligible, examples: [] },
    ],
    progress: { status: "NEEDS_REVIEW", stored_status: "NEEDS_REVIEW", effective_status: "NEEDS_REVIEW", stage: 1, interval_days: 1, next_review_at: NOW, last_reviewed_at: NOW, review_count: 1, revision: 1 },
    rating_previews: { AGAIN: { kind: "SESSION_REQUEUE", interval_days: null }, HARD: { kind: "SCHEDULED", interval_days: 1 }, GOOD: { kind: "SCHEDULED", interval_days: 3 }, EASY: { kind: "SCHEDULED", interval_days: 7 } },
  }));
  function snapshot(mode, ids = cards.map(({ id: cardId }) => cardId), global = false) {
    return { id: SESSION, set_id: global ? null : SET, scope: global ? "GLOBAL" : "SET", mode, state: "ACTIVE", created_at: NOW, expires_at: "2026-12-04T00:00:00.000Z", completed_at: null, snapshot_size: ids.length, completed_items: 0, items: ids.map((vocabulary_id, position) => ({ vocabulary_id, position, evidence: null })) };
  }
  await page.route("**/api/learning-path/sets/*/passes", (route) => route.fulfill(responses.error(404, "CEFR_PASS_NOT_FOUND", "Unavailable.")));
  await page.route("**/api/learning/sets/**", (route) => {
    const mode = new URL(route.request().url()).searchParams.get("mode") ?? "SRS";
    const currentCards = mode === "SRS" ? cards.filter((card) => readDue().includes(card.id)) : cards;
    return route.fulfill(success({ id: SET, name: "Bộ từ", topic: null, mode, evaluated_at: NOW, total_items: 2, eligible_count: currentCards.length, next_review_at: null, cards: currentCards }));
  });
  await page.route("**/api/learning/review/sessions", (route) => {
    const result = globalSession(snapshot("SRS", undefined, true), cards);
    globalSnapshot = result.session;
    return route.fulfill(success({ ...result, evaluated_at: NOW, replayed: false }, 201));
  });
  await page.route("**/api/learning-sessions**", (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      const sessionId = new URL(request.url()).pathname.split("/").at(-1);
      const savedSession = globalSnapshot?.id === sessionId ? globalSnapshot : session;
      return route.fulfill(success({ ...savedSession, can_continue: true }));
    }
    if (request.method() === "PUT") {
      const vocabulary_id = new URL(request.url()).pathname.split("/").at(-2);
      writes.push({ vocabulary_id, kind: "reveal" });
      const revealed = session.items.map((entry) => entry.vocabulary_id === vocabulary_id ? { ...entry, evidence: "NORMAL_REVEALED" } : entry);
      session = { ...session, completed_items: revealed.filter((entry) => entry.evidence).length, items: revealed };
      return route.fulfill(success({ item: { vocabulary_id, evidence: "NORMAL_REVEALED", evidence_at: NOW }, session, replayed: false, already_acknowledged: false }));
    }
    const body = request.postDataJSON();
    creates.push(body);
    session = { ...snapshot(body.mode, body.mode === "NORMAL" ? body.vocabulary_ids : readDue()), id: nextSessionId(creates.length), session_intent: body.session_intent ?? "STANDARD" };
    return route.fulfill(success({ session, replayed: false }, 201));
  });
  await page.route("**/api/learning/events", async (route) => {
    const body = route.request().postDataJSON();
    writes.push({ kind: "rating", body });
    await route.fulfill(await rate(body));
  });
  await page.route("**/api/ai/vocabulary-explanations", async (route) => {
    requests.push(route.request().postDataJSON());
    const response = await respond(requests.length);
    await route.fulfill(response).catch((error) => { if (!/closed|canceled|already handled|interception/i.test(error.message)) throw error; });
  });
  return { requests, creates, writes };
}

const aiButton = (page) => page.getByRole("button", { name: "Giải thích AI", exact: true });
const aiDialog = (page) => page.locator("[data-ai-explanation-surface]");

function explanationLayout(dialog) {
  return dialog.evaluate((element) => Object.fromEntries(
    [["dialog", element], ...["header", "[role=tablist]", "footer"].map((selector) => [selector, element.querySelector(selector)])]
      .map(([key, node]) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return [key, { x, y, width, height }];
      }),
  ));
}

async function openAndLoadExplanation(page) {
  await aiButton(page).click();
  await aiDialog(page).getByRole("button", { name: "Xem giải thích" }).click();
  await expect(aiDialog(page).getByText("Dùng trong giao tiếp.")).toBeVisible();
}

test("HD-77 reuses an explanation after five minutes in the same learning session", async ({ page }) => {
  const initialTime = Date.parse(NOW);
  await page.clock.setFixedTime(initialTime);
  const { requests, writes } = await mock(page);
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await openAndLoadExplanation(page);
  await page.keyboard.press("Escape");
  await page.clock.setFixedTime(initialTime + 300_001);
  await aiButton(page).click();
  await expect(aiDialog(page).getByText("Dùng trong giao tiếp.")).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(writes).toEqual([]);
});

test("HD-77 a completed review clears the cache before a new session with the same sense", async ({ page }) => {
  let active;
  let completed = false;
  const { requests, writes } = await mock(page, {
    globalSession: (session, cards) => {
      active = { ...session, id: completed ? id(90) : SESSION, snapshot_size: 1, items: session.items.slice(0, 1) };
      return { session: active, cards: cards.slice(0, 1) };
    },
    rate: (body) => {
      completed = true;
      return success({
        vocabulary_id: body.vocabulary_id, status: "LEARNED", stored_status: "LEARNED", effective_status: "LEARNED",
        stage: 2, interval_days: 3, next_review_at: "2026-11-30T00:00:00.000Z", last_reviewed_at: NOW,
        review_count: 2, revision: 2,
        reward: { source_event_id: body.event_id, xp_earned: 1, replayed: false, total_xp: 1, level: 1, level_min_xp: 0, next_level_xp: 50, is_max_level: false },
        session: { ...active, state: "COMPLETED", completed_at: NOW, completed_items: 1, items: [{ ...active.items[0], evidence: "SRS_GOOD" }] },
        streak: { current_streak: 1, completed_today: true, last_qualified_date: "2026-11-27", timezone: "Asia/Ho_Chi_Minh", evaluated_at: NOW },
      });
    },
  });
  await page.goto("/review/global");
  await page.getByRole("button", { name: "word-1" }).press("Space");
  await openAndLoadExplanation(page);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Tốt" }).click();
  await expect(page.getByRole("heading", { name: "Hoàn thành phiên ôn tập" })).toBeVisible();
  await page.getByRole("button", { name: "Ôn tiếp" }).click();
  await page.getByRole("button", { name: "word-1" }).press("Space");
  expect(requests).toHaveLength(1);
  await aiButton(page).click();
  await expect(aiDialog(page).getByText("Dùng trong giao tiếp.")).toBeVisible();
  expect(requests.map(({ context }) => context.session_id)).toEqual([SESSION, id(90)]);
  expect(writes).toHaveLength(1);
  expect(writes[0].body.session_id).toBe(SESSION);
});

test("HD-77 logout in another tab clears an open cached explanation", async ({ page, context }) => {
  let signedIn = true;
  const options = { getUser: () => signedIn ? learner : null, authHandlers: {
    "/api/auth/logout": () => { signedIn = false; return responses.noContent(); },
  } };
  const { requests } = await mock(page, options);
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await openAndLoadExplanation(page);
  const logoutPage = await context.newPage();
  await mock(logoutPage, options);
  await logoutPage.goto("/my/vocabulary-sets");
  await logoutPage.getByRole("button", { name: /Mở menu tài khoản/ }).click();
  await logoutPage.getByLabel("Tài khoản", { exact: true }).getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(aiDialog(page)).toHaveCount(0);
  expect(requests).toHaveLength(1);
});

for (const width of [320, 390, 768, 1440]) {
  test(`SRS badge and modal at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width < 700 ? 580 : 760 });
    const { requests, writes } = await mock(page);
    await page.goto(`/learn/vocabulary-sets/${SET}`);
    await expect(aiButton(page)).toHaveCount(0);
    await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
    await expect(aiButton(page)).toBeVisible();
    expect(requests).toHaveLength(0);
    const badge = await aiButton(page).boundingBox();
    const ratings = await page.getByRole("region", { name: "Đánh giá SRS" }).boundingBox();
    expect(badge.width).toBeGreaterThanOrEqual(44);
    expect(badge.height).toBeGreaterThanOrEqual(44);
    expect(badge.y + badge.height).toBeLessThan(ratings.y);
    expect(await aiButton(page).evaluate((button) => button.previousElementSibling?.textContent)).toBe("A1");
    const surface = aiButton(page).locator(":scope > span");
    await expect(surface).toHaveCSS("background-image", /linear-gradient.*156, 67, 236.*94, 97, 237.*7, 123, 173/);
    await expect(surface).toHaveCSS("color", "rgb(255, 255, 255)");
    await aiButton(page).hover();
    await expect(surface).toHaveCSS("filter", "brightness(1.02)");
    if (width === 320 || width === 1440) await aiButton(page).screenshot({ path: info.outputPath(`ocean-assistant-${width}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const stage = page.locator(".learning-flip-stage");
    const cardBefore = await stage.boundingBox();
    await aiButton(page).press("Enter");
    const dialog = aiDialog(page);
    await expect(dialog.getByRole("button", { name: "Đóng" })).toBeFocused();
    await expect(dialog.getByText(/chuyển từ tiếng Anh, từ loại và nghĩa tiếng Việt đến Google Gemini/)).toBeVisible();
    await expect(dialog.getByText(/CEFR/)).toHaveCount(0);
    expect(requests).toHaveLength(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(aiButton(page)).toBeFocused();
    expect(requests).toHaveLength(0);
    await aiButton(page).press("Enter");
    const confirm = dialog.getByRole("button", { name: "Xem giải thích" });
    await expect(confirm).toBeVisible();
    await expect(confirm).toHaveCSS("background-image", "none");
    await confirm.press("Enter");
    const usage = dialog.getByRole("tab", { name: "Cách dùng" });
    await expect(usage).toHaveAttribute("aria-selected", "true");
    await expect(usage).toHaveCSS("border-bottom-width", "2px");
    await expect(usage).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const layout = await explanationLayout(dialog);
    expect(await stage.boundingBox()).toEqual(cardBefore);
    const usageBox = await usage.boundingBox();
    expect(usageBox.height).toBeGreaterThanOrEqual(44);
    expect(usageBox.x).toBe(layout["[role=tablist]"].x);
    await expect(usage).toHaveCSS("flex-grow", "0");
    const lastTabBox = await dialog.getByRole("tab", { name: "Ghi nhớ" }).boundingBox();
    expect(lastTabBox.x + lastTabBox.width).toBeLessThan(layout["[role=tablist]"].x + layout["[role=tablist]"].width);
    await usage.press("ArrowRight");
    await expect(dialog.getByRole("tab", { name: "Mở rộng" })).toBeFocused();
    await expect(dialog.getByText("An example.")).toBeVisible();
    expect(await explanationLayout(dialog)).toEqual(layout);
    await dialog.getByRole("tab", { name: "Ghi nhớ" }).click();
    await expect(dialog.getByText("Ghi nhớ qua ví dụ.")).toBeVisible();
    expect(await explanationLayout(dialog)).toEqual(layout);
    await expect(dialog.getByText("Nội dung AI chỉ để tham khảo và có thể sai.")).toBeInViewport();
    await expect(dialog.getByText("Nội dung AI chỉ để tham khảo và có thể sai.")).toHaveCSS("max-width", "none");
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(15);
    expect(box.x + box.width).toBeLessThanOrEqual(width - 15);
    if (width === 320 || width === 1440) await dialog.screenshot({ path: info.outputPath(`assistant-${width}.png`) });
    await page.keyboard.press("Escape");
    await expect(aiButton(page)).toBeFocused();
    expect(await stage.boundingBox()).toEqual(cardBefore);
    await expect(page.getByRole("region", { name: "Đánh giá SRS" })).toBeVisible();
    await aiButton(page).press("Space");
    await expect(aiDialog(page).getByRole("tab", { name: "Cách dùng" })).toBeVisible();
    expect(requests).toEqual([{ vocabulary_id: id(1), meaning_id: id(11), context: { kind: "set", set_id: SET } }]);
    expect(writes).toEqual([]);
  });
}

test("NORMAL AI dialog suspends navigation and does not acknowledge an extra reveal", async ({ page }) => {
  const { requests, writes } = await mock(page);
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  await page.getByRole("button", { name: "Ôn tập thường" }).click();
  await expect(page.getByRole("button", { name: "Ôn tập thường" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Bộ từ — Ôn tập thường" })).toBeAttached();
  await expect(page.getByText(/Đang chuyển chế độ|Đang chuẩn bị phiên học/)).toHaveCount(0);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await aiButton(page).click();
  const dialog = aiDialog(page);
  await dialog.getByRole("button", { name: "Xem giải thích" }).click();
  await expect(dialog.getByRole("tab", { name: "Cách dùng" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "nghĩa word-1" })).toBeVisible();
  expect(writes).toEqual([{ vocabulary_id: id(1), kind: "reveal" }]);
  expect(requests).toHaveLength(1);
  await page.getByRole("button", { name: /Thẻ sau/ }).click();
  await page.getByRole("heading", { name: "word-2", exact: true }).press("Space");
  expect(requests).toHaveLength(1);
  await aiButton(page).click();
  await expect(dialog.getByText("Dùng trong giao tiếp.")).toBeVisible();
  expect(requests.map(({ vocabulary_id }) => vocabulary_id)).toEqual([id(1), id(2)]);
  expect(writes).toEqual([{ vocabulary_id: id(1), kind: "reveal" }, { vocabulary_id: id(2), kind: "reveal" }]);
});

test("Global Review uses an independent flip target and sends owned session context", async ({ page }) => {
  const { requests, writes } = await mock(page);
  await page.goto("/review/global");
  await page.getByRole("button", { name: "word-1" }).press("Space");
  await expect(page.getByRole("button", { name: "nghĩa word-1" })).toBeFocused();
  expect(await aiButton(page).evaluate((button) => button.parentElement.closest('[role="button"], button'))).toBeNull();
  await aiButton(page).press("Space");
  await aiDialog(page).getByRole("button", { name: "Xem giải thích" }).click();
  await expect(aiDialog(page).getByText("Dùng trong giao tiếp.")).toBeVisible();
  await aiDialog(page).getByRole("button", { name: "Đóng" }).click();
  await expect(aiButton(page)).toBeFocused();
  await expect(page.getByRole("region", { name: "Đánh giá SRS" })).toBeVisible();
  expect(requests).toEqual([{ vocabulary_id: id(1), meaning_id: id(11), context: { kind: "global_review", session_id: SESSION } }]);
  expect(writes).toEqual([]);
});

test("close during loading, late result, timeout and 429 allow only explicit retry", async ({ page }) => {
  const late = deferredResponse();
  const { requests } = await mock(page, { respond: (attempt) => [late.response, responses.error(429, "AI_RATE_LIMITED", "private"), responses.error(504, "AI_TIMEOUT", "private"), success(answer)][attempt - 1] });
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await aiButton(page).click();
  const dialog = aiDialog(page);
  await dialog.getByRole("button", { name: "Xem giải thích" }).click();
  await expect(dialog.getByRole("status")).toContainText("Đang tải");
  await expect.poll(() => requests.length).toBe(1);
  await dialog.getByRole("button", { name: "Đóng" }).click();
  late.resolve(success(answer));
  await expect(dialog).toHaveCount(0);
  await aiButton(page).click();
  await expect(dialog.getByRole("alert")).toContainText("đã gửi nhiều yêu cầu");
  await dialog.getByRole("button", { name: "Thử lại" }).click();
  await expect(dialog.getByRole("alert")).toContainText("quá nhiều thời gian");
  await page.keyboard.press("Escape");
  await aiButton(page).click();
  await expect(dialog.getByText("Dùng trong giao tiếp.")).toBeVisible();
  expect(requests).toHaveLength(4);
});

test("ineligible sense keeps ordinary Flashcard available without AI", async ({ page }) => {
  const { requests } = await mock(page, { eligible: false });
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await expect(page.getByRole("region", { name: "Đánh giá SRS" })).toBeVisible();
  await expect(aiButton(page)).toHaveCount(0);
  expect(requests).toHaveLength(0);
});

test("Assistant 401 closes the dialog and revalidates the expired login", async ({ page }) => {
  let user = learner;
  const { requests } = await mock(page, {
    getUser: () => user,
    respond: () => {
      user = null;
      return responses.guest();
    },
  });
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await aiButton(page).click();
  await aiDialog(page).getByRole("button", { name: "Xem giải thích" }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(aiDialog(page)).toHaveCount(0);
  expect(requests).toHaveLength(1);
});

test("account switch clears a cached result even when vocabulary and mock session IDs are reused", async ({ page }) => {
  let user = learner;
  const { requests } = await mock(page, { getUser: () => user });
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await aiButton(page).click();
  await aiDialog(page).getByRole("button", { name: "Xem giải thích" }).click();
  await expect(aiDialog(page).getByText("Dùng trong giao tiếp.")).toBeVisible();
  expect(await page.evaluate(() => Object.values(sessionStorage).some((value) => value.includes("Dùng trong giao tiếp.")))).toBe(false);
  user = { ...learner, id: "user-2" };
  await page.evaluate(() => {
    const channel = new BroadcastChannel("elvocab-auth-session");
    channel.postMessage("session-changed");
    channel.close();
  });
  await expect(aiDialog(page)).toHaveCount(0);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await aiButton(page).click();
  await expect(aiDialog(page).getByRole("button", { name: "Xem giải thích" })).toBeVisible();
  expect(requests).toHaveLength(1);
});

test("short viewport scrolls explanation body while header and footer stay available", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 400 });
  const repeated = "Nội dung giải thích bổ sung ".repeat(6).trim();
  await mock(page, { respond: () => success({ ...answer, usage: { ...answer.usage, contexts: [repeated, repeated, repeated], common_errors: [repeated, repeated, repeated] } }) });
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await aiButton(page).click();
  const dialog = aiDialog(page);
  await dialog.getByRole("button", { name: "Xem giải thích" }).click();
  await expect(dialog.getByRole("tab", { name: "Cách dùng" })).toBeVisible();
  const geometry = await dialog.evaluate((element) => {
    const body = element.querySelector('[role="tabpanel"]:not([hidden])');
    const tabs = element.querySelector('[role="tablist"]');
    const tabsY = tabs.getBoundingClientRect().y;
    const headerY = element.querySelector("header").getBoundingClientRect().y;
    const footerY = element.querySelector("footer").getBoundingClientRect().y;
    body.scrollTop = body.scrollHeight;
    return { scrollTop: body.scrollTop, tabsY, finalTabsY: tabs.getBoundingClientRect().y, outerScroll: element.scrollTop, headerY, footerY, finalHeaderY: element.querySelector("header").getBoundingClientRect().y,
      finalFooterY: element.querySelector("footer").getBoundingClientRect().y, bottom: element.getBoundingClientRect().bottom };
  });
  expect(geometry.scrollTop).toBeGreaterThan(0);
  expect(geometry.outerScroll).toBe(0);
  expect(geometry.tabsY).toBe(geometry.finalTabsY);
  expect(geometry.headerY).toBe(geometry.finalHeaderY);
  expect(geometry.footerY).toBe(geometry.finalFooterY);
  expect(geometry.bottom).toBeLessThanOrEqual(385);
  await page.locator(".learning-flip-stage .learning-card-back h3").evaluate((heading) => heading.focus());
  expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
});

test("AI modal preserves recovery identity and pending rating isolation after SRS synchronization", async ({ page }) => {
  let due = [id(1), id(2)];
  const replacement = "20000000-0000-4000-8000-000000000099";
  const rating = deferredResponse();
  const { requests, creates, writes } = await mock(page, {
    readDue: () => due,
    nextSessionId: (count) => count === 1 ? SESSION : replacement,
    rate: () => rating.response,
  });
  const sessionKey = "elvocab.backend-learning-session.ordinary:v3:user-1:" + SET + ":SRS_FLASHCARD";
  const savedSession = () => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)).session_id, sessionKey);
  await page.goto("/learn/vocabulary-sets/" + SET);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await aiButton(page).click();
  await aiDialog(page).getByRole("button", { name: "Xem giải thích" }).click();
  await expect(aiDialog(page).getByText("Dùng trong giao tiếp.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(aiButton(page)).toBeFocused();
  expect(creates).toHaveLength(1);
  expect(writes).toHaveLength(0);
  expect(await savedSession()).toBe(SESSION);

  await page.getByRole("button", { name: "Lại, Trong phiên này" }).click();
  await expect.poll(() => writes.length).toBe(1);
  const originalRating = writes[0].body;
  expect(originalRating).toMatchObject({ session_id: SESSION, vocabulary_id: id(1), rating: "AGAIN", event_id: expect.any(String) });
  await expect(aiButton(page)).toBeDisabled();
  await expect(aiDialog(page)).toHaveCount(0);
  rating.resolve(responses.error(503, "MOCK_PENDING_RETRY", "The rating result is unavailable."));
  await expect(page.getByRole("button", { name: "Thử lại", exact: true })).toBeVisible();

  due = [id(2)];
  await page.reload();
  await expect(page.getByRole("heading", { name: "Tiến độ ôn tập đã thay đổi" })).toBeVisible();
  await expect(aiButton(page)).toHaveCount(0);
  await expect(aiDialog(page)).toHaveCount(0);
  expect(await savedSession()).toBe(SESSION);
  expect(creates).toHaveLength(1);
  expect(writes).toHaveLength(1);
  await page.getByRole("button", { name: "Tiếp tục ôn tập" }).click();
  await expect(page.getByRole("heading", { name: "word-2", exact: true })).toBeVisible();
  expect(await savedSession()).toBe(replacement);
  expect(creates[1]).toEqual({ set_id: SET, mode: "SRS", operation_id: expect.any(String) });
  await page.getByRole("heading", { name: "word-2", exact: true }).press("Space");
  await aiButton(page).click();
  await expect(aiDialog(page).getByRole("button", { name: "Xem giải thích" })).toBeVisible();
  await aiDialog(page).getByRole("button", { name: "Xem giải thích" }).click();
  await expect(aiDialog(page).getByText("Dùng trong giao tiếp.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "nghĩa word-2", exact: true })).toBeVisible();
  expect(await savedSession()).toBe(replacement);
  expect(writes).toEqual([{ kind: "rating", body: originalRating }]);
  expect(requests.map(({ vocabulary_id, meaning_id }) => [vocabulary_id, meaning_id])).toEqual([[id(1), id(11)], [id(2), id(12)]]);
});

for (const width of [1280, 1440, 1536]) {
  test(`desktop ${width}px opens non-modal right-side panel without shifting Flashcard`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const { requests, writes } = await mock(page);
    await page.goto(`/learn/vocabulary-sets/${SET}`);
    await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
    await expect(aiButton(page)).toBeVisible();

    const stage = page.locator(".learning-flip-stage");
    const progress = page.locator(".learning-progress");
    const controls = page.getByRole("region", { name: "Đánh giá SRS" });
    const cardBefore = await stage.boundingBox();
    const progressBefore = await progress.boundingBox();
    const controlsBefore = await controls.boundingBox();

    await aiButton(page).click();
    const panel = page.locator("[data-ai-explanation-panel]");
    await expect(panel).toBeVisible();
    await expect(page.locator("[data-ai-explanation-dialog]")).toHaveCount(0);

    await panel.getByRole("button", { name: "Xem giải thích" }).click();
    await expect(panel.getByText("Dùng trong giao tiếp.")).toBeVisible();

    expect(await stage.boundingBox()).toEqual(cardBefore);
    expect(await progress.boundingBox()).toEqual(progressBefore);
    expect(await controls.boundingBox()).toEqual(controlsBefore);

    const panelBox = await panel.boundingBox();
    expect(Math.abs(panelBox.y - cardBefore.y)).toBeLessThanOrEqual(2);
    const gap = panelBox.x - (cardBefore.x + cardBefore.width);
    expect(gap).toBeGreaterThanOrEqual(16);
    expect(gap).toBeLessThanOrEqual(24);
    expect(panelBox.width).toBeGreaterThanOrEqual(320);
    expect(panelBox.width).toBeLessThanOrEqual(400);
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(width - 15);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    // Non-modal: close button restores focus; clicking card flips to front and closes panel
    await panel.getByRole("button", { name: "Đóng" }).click();
    await expect(panel).toHaveCount(0);
    expect(await stage.boundingBox()).toEqual(cardBefore);
    await expect(aiButton(page)).toBeFocused();

    // Reopen cached explanation -> 0 new requests, then flip card to front -> closes panel
    await aiButton(page).click();
    await expect(panel.getByText("Dùng trong giao tiếp.")).toBeVisible();
    expect(requests).toHaveLength(1);
    await page.getByRole("heading", { name: "word-1", exact: true }).click();
    await expect(panel).toHaveCount(0);
    expect(writes).toEqual([]);
  });
}

test("1279px modal and 1280px panel preserve focus and request state in both directions", async ({ page }) => {
  await page.setViewportSize({ width: 1279, height: 800 });
  const pending = deferredResponse();
  const { requests, writes } = await mock(page, { respond: () => pending.response });
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  const normalMode = page.getByRole("button", { name: "Ôn tập thường" });
  await normalMode.click();
  await expect(normalMode).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Bộ từ — Ôn tập thường" })).toBeAttached();
  await expect(page.getByText(/Đang chuyển chế độ|Đang chuẩn bị phiên học/)).toHaveCount(0);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");

  const dialog = page.locator("dialog[data-ai-explanation-dialog]:modal");
  const panel = page.locator("aside[data-ai-explanation-panel]");
  const close = aiDialog(page).getByRole("button", { name: "Đóng" });
  const confirm = aiDialog(page).getByRole("button", { name: "Xem giải thích" });
  const stage = page.locator(".learning-flip-stage");
  const cardBefore = await stage.boundingBox();
  await aiButton(page).press("Enter");
  await expect(dialog).toBeVisible();
  expect(await stage.boundingBox()).toEqual(cardBefore);
  await confirm.focus();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(panel).toBeVisible();
  await expect(confirm).toBeFocused();
  expect(requests).toHaveLength(0);
  await confirm.press("Enter");
  await expect(panel.getByRole("status")).toContainText("Đang tải");
  await expect.poll(() => requests.length).toBe(1);

  await page.setViewportSize({ width: 1279, height: 800 });
  await expect(dialog.getByRole("status")).toContainText("Đang tải");
  await expect(close).toBeFocused();
  await normalMode.focus();
  await expect(close).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(panel.getByRole("status")).toContainText("Đang tải");
  await expect(close).toBeFocused();
  pending.resolve(success(answer));
  await panel.getByRole("tab", { name: "Mở rộng" }).click();
  await expect(panel.getByText("An example.")).toBeVisible();
  await expect(panel.getByRole("tab", { name: "Mở rộng" })).toBeFocused();

  await page.setViewportSize({ width: 1279, height: 800 });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("tab", { name: "Mở rộng", selected: true })).toBeFocused();
  await expect(dialog.getByText("An example.")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(panel.getByRole("tab", { name: "Mở rộng", selected: true })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(panel.getByText("An example.")).toBeVisible();
  await expect(aiButton(page)).toBeVisible();
  await normalMode.focus();
  await page.setViewportSize({ width: 1440, height: 800 });
  await expect(normalMode).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(normalMode).toBeFocused();
  await aiButton(page).press("Enter");
  await expect(panel.getByText("Dùng trong giao tiếp.")).toBeVisible();
  await close.press("Escape");
  await expect(aiButton(page)).toBeFocused();
  expect(requests).toHaveLength(1);
  expect(writes).toEqual([{ kind: "reveal", vocabulary_id: id(1) }]);
});

test("1440x520 panel follows the learning scroll and keeps result scrolling independent", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 520 });
  const longText = "Nội dung mô phỏng dùng để kiểm tra vùng cuộn. ".repeat(3).trim();
  const { requests } = await mock(page, { respond: () => success({
    ...answer,
    usage: { contexts: [longText, longText, longText], confusables: [], common_errors: [longText, longText, longText] },
  }) });
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await aiButton(page).focus();
  const stage = page.locator(".learning-flip-stage");
  const beforeOpen = await stage.boundingBox();
  await aiButton(page).press("Enter");
  const panel = page.locator("aside[data-ai-explanation-panel]");
  await panel.getByRole("button", { name: "Xem giải thích" }).press("Enter");
  const content = panel.getByRole("tabpanel");
  await expect(content).toBeVisible();
  const before = await stage.boundingBox();
  expect(before).toEqual(beforeOpen);
  const beforePanel = await panel.boundingBox();
  const shell = page.locator(".learning-focus-shell");
  const start = await shell.evaluate((node) => node.scrollTop);
  await shell.evaluate((node) => { node.scrollTop += 60; });
  await expect.poll(async () => Math.abs((await panel.boundingBox()).y - (await stage.boundingBox()).y)).toBeLessThan(1);
  const after = await stage.boundingBox();
  const afterPanel = await panel.boundingBox();
  expect(await shell.evaluate((node) => node.scrollTop)).toBe(start + 60);
  expect(before.y - after.y).toBe(60);
  expect(beforePanel.y - afterPanel.y).toBe(60);
  expect([after.x, after.width, after.height]).toEqual([before.x, before.width, before.height]);
  expect(afterPanel.x - after.x - after.width).toBe(16);
  expect(afterPanel.width).toBe(400);
  expect(afterPanel.y + afterPanel.height).toBeLessThanOrEqual(504);

  const layout = await explanationLayout(panel);
  await content.evaluate((node) => { node.scrollTop = node.scrollHeight; });
  expect(await content.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  expect(await shell.evaluate((node) => node.scrollTop)).toBe(start + 60);
  expect(await explanationLayout(panel)).toEqual(layout);
  await page.screenshot({ path: info.outputPath("assistant-1440x520-scrolled.png") });
  await page.keyboard.press("Escape");
  await expect(aiButton(page)).toBeFocused();
  expect(await stage.boundingBox()).toEqual(after);
  expect(requests).toHaveLength(1);
  await writeFile(info.outputPath("scroll-geometry.json"), JSON.stringify({ before, beforePanel, after, afterPanel }));
});

test("Global Review unmount aborts the browser request and retains only successful cache entries", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  const late = deferredResponse();
  const { requests, writes } = await mock(page, { respond: (attempt) => attempt === 1 ? late.response : success(answer) });
  await page.goto("/review/global");
  const firstCard = page.getByRole("button", { name: "word-1", exact: true });
  const exit = page.getByRole("link", { name: "Trung tâm ôn tập" });
  const openFirstCard = async () => {
    await firstCard.press("Space");
    await aiButton(page).click();
  };
  await openFirstCard();
  await aiDialog(page).getByRole("button", { name: "Xem giải thích" }).click();
  await expect(aiDialog(page).getByRole("status")).toContainText("Đang tải");
  await expect.poll(() => requests.length).toBe(1);
  const failed = page.waitForEvent("requestfailed", (request) => new URL(request.url()).pathname === "/api/ai/vocabulary-explanations");
  await exit.click();
  await expect(page).toHaveURL(/\/review$/);
  expect((await failed).failure()?.errorText).toBe("net::ERR_ABORTED");
  late.resolve(success({ ...answer, usage: { ...answer.usage, contexts: ["Phản hồi đã bị hủy."] } }));

  await page.goBack();
  await openFirstCard();
  await expect(aiDialog(page).getByText("Dùng trong giao tiếp.")).toBeVisible();
  await expect(aiDialog(page).getByText("Phản hồi đã bị hủy.")).toHaveCount(0);
  expect(requests).toHaveLength(2);
  expect(requests[1]).toEqual(requests[0]);
  await exit.click();
  await expect(page).toHaveURL(/\/review$/);
  await expect(page.getByRole("heading", { name: "Ôn tập từ vựng" })).toBeAttached();
  await expect(aiDialog(page)).toHaveCount(0);
  await page.goBack();
  await openFirstCard();
  await expect(aiDialog(page).getByText("Dùng trong giao tiếp.")).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(writes).toEqual([]);
});

test("NORMAL desktop panel closes on card navigation and Global Review works in panel mode", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  const { requests } = await mock(page);
  await page.goto(`/learn/vocabulary-sets/${SET}`);
  await page.getByRole("button", { name: "Ôn tập thường" }).click();
  await expect(page.getByText(/Đang chuyển chế độ|Đang chuẩn bị phiên học/)).toHaveCount(0);
  await page.getByRole("heading", { name: "word-1", exact: true }).press("Space");
  await aiButton(page).click();
  const panel = page.locator("[data-ai-explanation-panel]");
  await panel.getByRole("button", { name: "Xem giải thích" }).click();
  await expect(panel.getByText("Dùng trong giao tiếp.")).toBeVisible();

  // Navigating to next card closes panel without auto-requesting next card
  await page.getByRole("button", { name: /Thẻ sau/ }).click();
  await expect(panel).toHaveCount(0);
  await page.getByRole("heading", { name: "word-2", exact: true }).press("Space");
  await expect(panel).toHaveCount(0);
  expect(requests).toHaveLength(1);

  // Global Review at 1440px opens panel
  await page.goto("/review/global");
  await page.getByRole("button", { name: "word-1", exact: true }).press("Space");
  await aiButton(page).click();
  await expect(page.locator("[data-ai-explanation-panel]")).toBeVisible();
  await page.locator("[data-ai-explanation-panel]").getByRole("button", { name: "Xem giải thích" }).click();
  await expect(page.locator("[data-ai-explanation-panel]").getByText("Dùng trong giao tiếp.")).toBeVisible();
});
