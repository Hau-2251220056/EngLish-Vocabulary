import { expect, test } from "@playwright/test";
import { deferredResponse, installAuthApiMock, publicUser, responses } from "./fixtures/auth-api.js";

const path = "/my/vocabulary-sets";
const enabledUser = { ...publicUser, capabilities: { ai_set_generator: true, ai_vocabulary_assistant: false } };
const item = (index, word) => ({ vocabulary_id: `word-${index}`, meaning_id: `sense-${index}`, word, part_of_speech: "noun", meaning_vi: "nghĩa", cefr_level: "A2" });
const items = [item(1, "airport"), item(2, "ticket"), item(3, "passport")];
const success = (data) => ({ status: 200, json: { success: true, data } });
const draft = (entries, requested = 15) => success({
  status: entries.length === requested ? "complete" : entries.length ? "partial" : "empty",
  requested_count: requested, returned_count: entries.length,
  draft: entries.length ? { name: "Du lịch", description: "Chuẩn bị cho chuyến đi", cefr_level: "A2", items: entries } : null,
});

async function mock(page, { user = () => enabledUser, generate = () => draft(items), save } = {}) {
  // Any API not specifically mocked fails locally instead of reaching the Vite proxy.
  await page.route("**/api/**", (route) => route.fulfill({ status: 404, json: { success: false } }));
  await installAuthApiMock(page, { "/api/auth/me": () => responses.currentUser(user()) });
  const requests = [];
  const saves = [];
  const saved = { id: "set-ai", name: "Du lịch", description: "Chuẩn bị cho chuyến đi", cefr_level: "A2", topic_id: null, item_count: 0, items: [] };
  await page.route("**/api/my/vocabulary-sets**", async (route) => {
    if (route.request().method() === "POST") {
      saves.push(route.request().postDataJSON());
      return route.fulfill(save?.(saves.length) ?? success(saved));
    }
    return route.fulfill(success(route.request().url().endsWith("/set-ai") ? saved : []));
  });
  await page.route("**/api/vocabulary-set-picker?**", (route) => route.fulfill(success([{ id: "word-4", word: "map", source: "CANONICAL", primary_meaning: null }])));
  await page.route("**/api/ai/set-drafts", async (route) => {
    const request = route.request();
    requests.push({ body: request.postDataJSON(), header: request.headers()["x-elvocab-ai"] });
    const result = await generate(requests.length);
    // The browser may already have canceled a deliberately delayed response.
    await route.fulfill(result).catch((error) => { if (!/closed|canceled|already handled|interception/i.test(error.message)) throw error; });
  });
  return { requests, saves };
}

async function open(page) {
  await page.getByRole("button", { name: "Tạo bằng AI" }).click();
  return page.getByRole("dialog", { name: "Tạo bộ từ bằng AI" });
}

for (const width of [320, 390, 768, 1440]) {
  test(`modal fits and restores focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 450 });
    const result = deferredResponse();
    const { requests } = await mock(page, { generate: () => result.response });
    await page.goto(path);
    const entry = page.getByRole("button", { name: "Tạo bằng AI" });
    const manual = page.getByRole("button", { name: "Tạo bộ từ", exact: true }).first();
    await expect(entry).toHaveCSS("background-image", /linear-gradient.*156, 67, 236.*94, 97, 237.*7, 123, 173/);
    await expect(entry).toHaveCSS("color", "rgb(255, 255, 255)");
    await entry.hover();
    await expect(entry).toHaveCSS("filter", "brightness(1.02)");
    if (width === 320 || width === 1440) await entry.screenshot({ path: test.info().outputPath(`ocean-generator-${width}.png`) });
    await expect(manual).toHaveCSS("background-image", "none");
    const primaryBackground = await manual.evaluate((button) => getComputedStyle(button).backgroundColor);
    const dialog = await open(page);
    const prompt = dialog.getByLabel("Yêu cầu học tập");
    await expect(prompt).toBeFocused();
    await expect(dialog.getByRole("radio", { name: "A2" })).toBeChecked();
    await expect(dialog.getByRole("radio", { name: "15 từ" })).toBeChecked();
    await expect(prompt).toHaveAttribute("placeholder", "Ví dụ: Từ vựng giao tiếp khi đi du lịch...");
    await expect(dialog.getByText(/không nhập thông tin cá nhân/i)).toBeVisible();
    const firstChip = dialog.getByText("A1", { exact: true });
    const chipBounds = await firstChip.boundingBox();
    expect(chipBounds.width).toBeGreaterThanOrEqual(44);
    expect(chipBounds.height).toBeGreaterThanOrEqual(44);
    await expect(firstChip).toHaveCSS("border-bottom-width", "1px");
    const geometry = await dialog.evaluate((element) => ({
      x: element.getBoundingClientRect().x, right: element.getBoundingClientRect().right,
      height: element.clientHeight, scroll: element.scrollHeight,
      horizontal: element.scrollWidth - element.clientWidth,
    }));
    expect(geometry.x).toBeGreaterThanOrEqual(15);
    expect(geometry.right).toBeLessThanOrEqual(width - 15);
    expect(geometry.height).toBeLessThanOrEqual(418);
    expect(geometry.horizontal).toBeLessThanOrEqual(1);
    if (width === 320) expect(geometry.scroll).toBeGreaterThan(geometry.height);
    if (width === 320 || width === 1440) {
      const screenshot = await dialog.screenshot({ path: test.info().outputPath(`generator-${width}.png`) });
      await test.info().attach(`generator-${width}`, { body: screenshot, contentType: "image/png" });
    }
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("radio", { name: "A2" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(dialog.getByRole("radio", { name: "B1" })).toBeChecked();
    const countChoice = dialog.getByText("20 từ", { exact: true });
    await countChoice.click();
    await expect(dialog.getByRole("radio", { name: "20 từ" })).toBeChecked();
    expect(requests).toHaveLength(0);
    await prompt.fill("Du lịch");
    const primary = dialog.getByRole("button", { name: "Tạo gợi ý" });
    await expect(primary).toHaveCSS("background-color", primaryBackground);
    const { width: actionWidth, height: actionHeight } = await primary.boundingBox();
    const initialDialog = await dialog.boundingBox();
    await primary.click();
    const loading = dialog.getByRole("button", { name: "Đang tạo..." });
    await expect(loading).toBeDisabled();
    await expect(loading).toHaveAttribute("aria-busy", "true");
    await expect(loading.locator("svg")).toHaveCount(1);
    await expect(prompt).toBeDisabled();
    const loadedBounds = await loading.boundingBox();
    expect(loadedBounds.width).toBe(actionWidth);
    expect(loadedBounds.height).toBe(actionHeight);
    expect(await dialog.boundingBox()).toEqual(initialDialog);
    await expect.poll(() => requests.length).toBe(1);
    await dialog.locator("form").dispatchEvent("submit");
    expect(requests).toEqual([{ body: { prompt: "Du lịch", cefr_level: "B1", count: 20 }, header: "1" }]);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(entry).toBeFocused();
    result.resolve(draft(items));
  });

  test(`draft editor icon actions fit at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 690 });
    const { saves } = await mock(page);
    await page.goto(path);
    const generator = await open(page);
    await generator.getByLabel("Yêu cầu học tập").fill("Từ vựng du lịch");
    await generator.getByRole("button", { name: "Tạo gợi ý" }).click();
    const editor = page.getByRole("dialog", { name: "Tạo bộ từ", exact: true });
    const input = editor.getByRole("searchbox", { name: "Tìm từ để thêm" });
    await expect(input).toHaveAttribute("placeholder", "Nhập từ vựng cần tìm...");
    await input.fill("map");
    await input.press("Enter");
    const add = editor.getByRole("button", { name: "Thêm map" });
    await expect(add).toBeVisible();
    const box = await editor.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(15);
    expect(box.x + box.width).toBeLessThanOrEqual(width - 15);
    expect(await editor.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    for (const name of ["Đóng", "Tìm từ", "Xóa nội dung tìm kiếm", "Thêm map", "Gỡ airport"]) {
      const action = editor.getByRole("button", { name, exact: true });
      const bounds = await action.boundingBox();
      expect(bounds.width).toBeGreaterThanOrEqual(44);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
    }
    if (width === 320 || width === 1440) {
      await add.scrollIntoViewIfNeeded();
      await editor.screenshot({ path: info.outputPath(`draft-editor-${width}.png`) });
    }
    await add.press("Enter");
    await expect(editor.getByRole("button", { name: "Gỡ map" })).toHaveCount(1);
    expect(saves).toHaveLength(0);
  });
}

test("partial draft is editable, only saves explicitly, and survives uncertain save", async ({ page }) => {
  const { requests, saves } = await mock(page, { save: (attempt) => attempt === 1 ? responses.error(500, "TEST_ERROR", "Internal") : undefined });
  await page.goto(path);
  const dialog = await open(page);
  await dialog.getByLabel("Yêu cầu học tập").fill("Từ vựng du lịch");
  await dialog.getByRole("button", { name: "Tạo gợi ý" }).click();
  const editor = page.getByRole("dialog", { name: "Tạo bộ từ", exact: true });
  await expect(editor.getByLabel("Tên bộ từ")).toHaveValue("Du lịch");
  await expect(editor.getByRole("combobox", { name: /CEFR/ })).toHaveValue("A2");
  await expect(editor.getByText("Tìm được 3/15 từ phù hợp.")).toBeVisible();
  await expect(editor.getByText("Ảnh bìa", { exact: true })).toHaveCount(0);
  expect(requests).toEqual([{ body: { prompt: "Từ vựng du lịch", cefr_level: "A2", count: 15 }, header: "1" }]);
  expect(saves).toHaveLength(0);
  await expect(editor.getByRole("button", { name: "Đóng" })).toHaveCSS("border-top-width", "0px");
  await editor.getByLabel("Tên bộ từ").fill("Du lịch đã chỉnh sửa");
  const remove = editor.getByRole("button", { name: "Gỡ ticket" });
  await expect(remove).toHaveCSS("border-top-width", "0px");
  await remove.press("Enter");
  const searchbox = editor.getByRole("searchbox", { name: "Tìm từ để thêm" });
  const search = editor.getByRole("button", { name: "Tìm từ", exact: true });
  await searchbox.fill("map");
  const inputBox = await searchbox.boundingBox();
  const searchBox = await search.boundingBox();
  expect(searchBox.x + searchBox.width).toBeLessThanOrEqual(inputBox.x + inputBox.width);
  expect(searchBox.y).toBe(inputBox.y);
  expect(searchBox.width).toBeGreaterThanOrEqual(44);
  expect(searchBox.height).toBeGreaterThanOrEqual(44);
  await search.click();
  await expect(editor.getByRole("button", { name: "Thêm map" })).toBeVisible();
  await editor.getByRole("button", { name: "Xóa nội dung tìm kiếm" }).press("Enter");
  await expect(searchbox).toBeFocused();
  await expect(searchbox).toHaveValue("");
  await expect(editor.getByRole("list", { name: "Kết quả tìm từ" })).toHaveCount(0);
  await searchbox.fill("map");
  await searchbox.press("Enter");
  const add = editor.getByRole("button", { name: "Thêm map", exact: true });
  await expect(add).toHaveCSS("border-top-width", "0px");
  await expect(add.locator("svg")).toHaveCount(1);
  await add.press("Enter");
  await expect(editor.getByRole("button", { name: "Đã thêm map", exact: true })).toBeDisabled();
  expect(saves).toHaveLength(0);
  const submit = editor.getByRole("button", { name: "Tạo bộ từ", exact: true });
  await submit.click();
  await expect(editor.getByRole("alert")).toContainText("Chưa xác định bộ từ đã được lưu hay chưa");
  await expect(editor.getByLabel("Tên bộ từ")).toHaveValue("Du lịch đã chỉnh sửa");
  await expect(editor.getByRole("button", { name: "Gỡ map" })).toBeVisible();
  expect(saves).toHaveLength(1);
  expect(saves[0]).toEqual({ name: "Du lịch đã chỉnh sửa", description: "Chuẩn bị cho chuyến đi", cefr_level: "A2", items: [1, 3, 4].map((id) => ({ vocabulary_id: `word-${id}` })) });
  await submit.click();
  await expect(page).toHaveURL(/\/my\/vocabulary-sets\/set-ai$/);
  expect(saves).toHaveLength(2);
});

test("validation, error retry, empty result and complete result require explicit requests", async ({ page }) => {
  const { requests, saves } = await mock(page, { generate: (attempt) => attempt === 1
    ? responses.error(429, "AI_RATE_LIMITED", "private upstream detail")
    : attempt === 2 ? draft([], 10) : draft(Array.from({ length: 10 }, (_, index) => item(index + 1, `term${index + 1}`)), 10) });
  await page.goto(path);
  const dialog = await open(page);
  const generate = dialog.getByRole("button", { name: "Tạo gợi ý" });
  await generate.click();
  await expect(dialog.getByRole("alert")).toContainText("1 đến 300");
  await dialog.getByLabel("Yêu cầu học tập").fill("a".repeat(301));
  await generate.click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  expect(requests).toHaveLength(0);
  await dialog.getByLabel("Yêu cầu học tập").fill("travel vocabulary");
  await dialog.getByText("10 từ", { exact: true }).click();
  await expect(dialog.getByRole("radio", { name: "10 từ" })).toBeChecked();
  await generate.click();
  await expect(dialog.getByRole("alert")).toContainText("đã gửi nhiều yêu cầu");
  await expect(dialog.getByLabel("Yêu cầu học tập")).toHaveValue("travel vocabulary");
  await dialog.getByRole("button", { name: "Thử lại" }).click();
  await expect(dialog.getByText(/Chưa tìm được từ phù hợp/)).toBeVisible();
  await dialog.getByLabel("Yêu cầu học tập").fill("airport travel vocabulary");
  await generate.click();
  const editor = page.getByRole("dialog", { name: "Tạo bộ từ", exact: true });
  await expect(editor.getByRole("listitem")).toHaveCount(10);
  expect(requests).toHaveLength(3);
  expect(saves).toHaveLength(0);
});

test("cancel and account switch isolate stale drafts", async ({ page }) => {
  const first = deferredResponse();
  const second = deferredResponse();
  let user = enabledUser;
  const { requests, saves } = await mock(page, { user: () => user, generate: (attempt) => attempt === 1 ? first.response : second.response });
  await page.goto(path);
  let dialog = await open(page);
  await dialog.getByLabel("Yêu cầu học tập").fill("Du lịch");
  await dialog.getByRole("button", { name: "Tạo gợi ý" }).click();
  await expect(dialog.getByRole("status")).toContainText("Đang tạo gợi ý");
  await expect(dialog.getByRole("button", { name: "Đang tạo..." })).toBeDisabled();
  await expect.poll(() => requests.length).toBe(1);
  await dialog.getByRole("button", { name: "Hủy" }).click();
  first.resolve(draft(items));
  await expect(dialog).toHaveCount(0);
  dialog = await open(page);
  await expect(dialog.getByLabel("Yêu cầu học tập")).toHaveValue("");
  await dialog.getByLabel("Yêu cầu học tập").fill("Phỏng vấn");
  await dialog.getByRole("button", { name: "Tạo gợi ý" }).click();
  await expect.poll(() => requests.length).toBe(2);
  user = { ...publicUser, id: "other-user" };
  await page.evaluate(() => {
    const channel = new BroadcastChannel("elvocab-auth-session");
    channel.postMessage("session-changed");
    channel.close();
  });
  await expect(page.getByRole("button", { name: "Tạo bằng AI" })).toHaveCount(0);
  second.resolve(draft(items));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(saves).toHaveLength(0);
});

test("missing capability preserves ordinary create without items", async ({ page }) => {
  const { requests, saves } = await mock(page, { user: () => publicUser });
  await page.goto(path);
  await expect(page.getByRole("button", { name: "Tạo bằng AI" })).toHaveCount(0);
  await page.getByRole("button", { name: "Tạo bộ từ", exact: true }).first().click();
  const editor = page.getByRole("dialog", { name: "Tạo bộ từ", exact: true });
  await editor.getByLabel("Tên bộ từ").fill("Tạo thủ công");
  await editor.getByRole("button", { name: "Tạo bộ từ", exact: true }).click();
  await expect(page).toHaveURL(/\/my\/vocabulary-sets\/set-ai$/);
  expect(saves).toEqual([{ name: "Tạo thủ công", description: null, cefr_level: null, cover_image_url: null }]);
  expect(requests).toHaveLength(0);
});
