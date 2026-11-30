import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "../../../backend/src/generated/prisma/client.ts";
import { hashPassword } from "../../../backend/src/utils/password-security.js";
import { configureTestEnvironment } from "../../../backend/test/helpers/test-environment.js";

configureTestEnvironment({ requireReset: true });

const prisma = new PrismaClient();
const runId = randomUUID();
const prefix = `E2E-Progress-${runId}`;
const domain = `${runId}.progress.integration.test`;
const password = `Safe-${randomUUID()}`;
const accounts = {
  learner: user("Progress Browser Learner"),
  outsider: user("Progress Browser Outsider"),
  firstUse: user("Progress First Use"),
  filteredEmpty: user("Progress Filtered Empty"),
  administrator: user("Progress Browser Admin", "ADMIN"),
};

let records;
let vocabularies;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await prisma.$connect();
  const passwordHash = await hashPassword(password);
  const createdUsers = await Promise.all(
    Object.entries(accounts).map(async ([key, account]) => [
      key,
      await prisma.uSER.create({
        data: { ...account, password_hash: passwordHash, is_active: true },
      }),
    ]),
  );
  records = Object.fromEntries(createdUsers);

  await prisma.vOCABULARY.createMany({
    data: Array.from({ length: 25 }, (_, index) => ({
      word: `${prefix} ${String(index + 1).padStart(2, "0")}`,
      phonetic: `/progress-${index + 1}/`,
    })),
  });
  vocabularies = await prisma.vOCABULARY.findMany({
    where: { word: { startsWith: prefix } },
    orderBy: { word: "asc" },
  });

  const statuses = [
    ...Array.from({ length: 8 }, () => "LEARNING"),
    ...Array.from({ length: 13 }, () => "LEARNED"),
    "NEEDS_REVIEW",
    "NEEDS_REVIEW",
  ];
  await prisma.vOCABULARY_SET.create({
    data: {
      name: `${prefix} Library`,
      owner_id: records.learner.id,
      is_public: false,
      items: {
        create: vocabularies.slice(0, statuses.length).map(({ id }, index) => ({
          vocabulary_id: id,
          position: index + 1,
        })),
      },
    },
  });
  await prisma.lEARNING_PROGRESS.createMany({
    data: statuses.map((status, index) => ({
      user_id: records.learner.id,
      vocabulary_id: vocabularies[index].id,
      status,
      review_count: index + 1,
      revision: index + 1,
      last_reviewed_at: new Date(Date.UTC(2026, 8, 24, 23 - index)),
      last_event_id: randomUUID(),
    })),
  });
  await prisma.lEARNING_PROGRESS.createMany({
    data: [
      {
        user_id: records.outsider.id,
        vocabulary_id: vocabularies[23].id,
        status: "LEARNED",
        review_count: 99,
        revision: 99,
        last_reviewed_at: new Date(Date.UTC(2026, 8, 25)),
      },
      {
        user_id: records.filteredEmpty.id,
        vocabulary_id: vocabularies[0].id,
        status: "LEARNING",
        review_count: 1,
        revision: 1,
        last_reviewed_at: new Date(Date.UTC(2026, 8, 25)),
      },
      {
        user_id: records.learner.id,
        vocabulary_id: vocabularies[24].id,
        status: "LEARNED",
        review_count: 1,
        revision: 1,
        last_reviewed_at: new Date(Date.UTC(2026, 8, 25)),
      },
    ],
  });
});

test.afterAll(async () => {
  try {
    const users = await prisma.uSER.findMany({
      where: { email: { endsWith: `@${domain}` } },
      select: { id: true },
    });
    const userIds = users.map(({ id }) => id);
    if (userIds.length > 0) {
      await prisma.lEARNING_PROGRESS.deleteMany({
        where: { user_id: { in: userIds } },
      });
      await prisma.aUTH_SESSION.deleteMany({
        where: { user_id: { in: userIds } },
      });
      // Deleting fixture Sets cascades their memberships before Vocabulary cleanup.
      await prisma.vOCABULARY_SET.deleteMany({
        where: { owner_id: { in: userIds }, name: { startsWith: prefix } },
      });
    }
    await prisma.vOCABULARY.deleteMany({
      where: { word: { startsWith: prefix } },
    });
    if (userIds.length > 0) {
      await prisma.uSER.deleteMany({ where: { id: { in: userIds } } });
    }

    expect(await controlledFixtureCount()).toBe(0);
  } finally {
    await prisma.$disconnect();
  }
});

test("USER sees isolated persisted overview without writes", async ({
  page,
}) => {
  const before = await progressSnapshot(records.learner.id);
  expect(before).toHaveLength(24);
  expect(before.filter(({ status }) => status === "LEARNED")).toHaveLength(14);
  expect(before).toContainEqual(expect.objectContaining({
    vocabulary_id: vocabularies[24].id,
    status: "LEARNED",
  }));
  await login(page, accounts.learner);
  await page.goto("/my/learning-progress");

  await expect(page.getByRole("heading", { name: "Tiến độ học tập" })).toBeVisible();
  await expect(page.locator(".learning-progress-summary-card")).toHaveCount(4);
  await expect(summaryCard(page, "Từ đã học").locator("strong")).toHaveText("23");
  await expect(summaryCard(page, "Đã thuộc").locator("strong")).toHaveText("13");
  await expect(summaryCard(page, "Đang học").locator("strong")).toHaveText("8");
  // The owned Set also makes all 23 unscheduled rows eligible for Review Center.
  await expect(summaryCard(page, "Đến hạn ôn hôm nay").locator("strong")).toHaveText("23");
  await expect(page.getByRole("list", { name: "Hoạt động học trong 7 ngày" }).getByRole("listitem")).toHaveCount(7);
  await expect(page.getByText("Chưa đủ dữ liệu để xác định hoạt động trong 7 ngày này.")).toBeVisible();
  await expect(page.getByText("Level hiện tại")).toBeVisible();
  await expect(page.getByText(vocabularies[23].word)).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Trạng thái" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Phân trang tiến độ" })).toHaveCount(0);

  expect(await progressSnapshot(records.learner.id)).toEqual(before);
  expect(await prisma.lEARNING_PROGRESS.count({
    where: { user_id: records.outsider.id },
  })).toBe(1);
});

test("real loading, safe error and retry resolve through the guarded API", async ({ page }) => {
  await login(page, accounts.learner);
  let progressRequests = 0;
  let allowSuccessfulRetry = false;
  let releaseInitialFailure;
  const initialFailureGate = new Promise((resolve) => {
    releaseInitialFailure = resolve;
  });
  await page.route("**/api/learning/progress**", async (route) => {
    progressRequests += 1;
    if (!allowSuccessfulRetry) {
      await initialFailureGate;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: { code: "INTERNAL_SERVER_ERROR", message: "Safe failure." },
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/my/learning-progress");
  await expect(page.getByRole("status")).toContainText("Đang tải tiến độ học tập");
  releaseInitialFailure();
  await expect(page.getByRole("alert")).toContainText("Không thể tải tiến độ học tập");
  allowSuccessfulRetry = true;
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.locator(".learning-progress-summary-card")).toHaveCount(4);
  expect(progressRequests).toBeGreaterThanOrEqual(2);
});

test("first-use Progress remains truthful without fabricated history", async ({ page }) => {
  await login(page, accounts.firstUse);
  await page.goto("/my/learning-progress");
  await expect(summaryCard(page, "Từ đã học")).toContainText("0");
  await expect(page.getByText("Chưa đủ dữ liệu để xác định hoạt động trong 7 ngày này.")).toBeVisible();
});

test("Guest and ADMIN cannot access the USER progress route", async ({ page }) => {
  await page.goto("/my/learning-progress");
  await expect(page).toHaveURL(/\/login$/);

  await login(page, accounts.administrator);
  await page.goto("/my/learning-progress");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('a[href="/my/learning-progress"]')).toHaveCount(0);
});

test("desktop shell scroll and mobile keyboard layout stay accessible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1366, height: 768 });
  await login(page, accounts.learner);
  await page.goto("/my/learning-progress");
  await expect(page.locator(".learning-progress-summary-card")).toHaveCount(4);
  await expect(page.locator(".authenticated-main")).toHaveCount(1);

  const desktop = await page.evaluate(() => {
    const content = document.querySelector(".authenticated-main");
    const sidebar = document.querySelector(".authenticated-sidebar");
    const before = sidebar.getBoundingClientRect();
    content.scrollTop = Math.min(400, content.scrollHeight - content.clientHeight);
    const after = sidebar.getBoundingClientRect();
    return {
      bodyOverflow: document.documentElement.scrollHeight - window.innerHeight,
      contentScrollable: content.scrollHeight > content.clientHeight,
      contentScrollTop: content.scrollTop,
      sidebarTopDelta: after.top - before.top,
      sidebarBottomDelta: after.bottom - before.bottom,
    };
  });
  expect(desktop.bodyOverflow).toBeLessThanOrEqual(1);
  expect(desktop.contentScrollable).toBe(true);
  expect(desktop.contentScrollTop).toBeGreaterThan(0);
  expect(Math.abs(desktop.sidebarTopDelta)).toBeLessThanOrEqual(1);
  expect(Math.abs(desktop.sidebarBottomDelta)).toBeLessThanOrEqual(1);
  const desktopSidebar = page.getByRole("complementary", { name: "Điều hướng chính" });
  await expect(desktopSidebar.getByText(accounts.learner.display_name, { exact: true })).toBeVisible();
  await expect(desktopSidebar.getByRole("button", { name: "Đăng xuất" })).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  const drawerButton = page.getByRole("button", { name: "Mở điều hướng" });
  await expect(drawerButton).toBeVisible();
  await drawerButton.click();
  await expect(page.getByRole("complementary", { name: "Điều hướng chính" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawerButton).toBeFocused();

  const mobile = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    summaryColumns: getComputedStyle(
      document.querySelector(".learning-progress-summary"),
    ).gridTemplateColumns.split(" ").length,
    activityDays: document.querySelectorAll(".learning-progress-activity-grid li").length,
  }));
  expect(mobile.overflow).toBeLessThanOrEqual(1);
  expect(mobile.summaryColumns).toBe(2);
  expect(mobile.activityDays).toBe(7);
});

function user(displayName, role = "USER") {
  const slug = displayName.toLowerCase().replaceAll(" ", "-");
  return {
    email: `${slug}@${domain}`,
    display_name: displayName,
    role,
  };
}

async function login(page, account) {
  await page.goto("/login");
  await page.locator("#login-email").fill(account.email);
  await page.locator("#login-password").fill(password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

function summaryCard(page, label) {
  return page.locator(".learning-progress-summary-card").filter({
    has: page.getByText(label, { exact: true }),
  });
}

function progressSnapshot(userId) {
  return prisma.lEARNING_PROGRESS.findMany({
    where: { user_id: userId },
    orderBy: { id: "asc" },
    select: {
      id: true,
      vocabulary_id: true,
      status: true,
      review_count: true,
      revision: true,
      last_reviewed_at: true,
      last_event_id: true,
      updated_at: true,
    },
  });
}

async function controlledFixtureCount() {
  const [users, sets, vocabulary] = await Promise.all([
    prisma.uSER.count({ where: { email: { endsWith: `@${domain}` } } }),
    prisma.vOCABULARY_SET.count({ where: { name: { startsWith: prefix } } }),
    prisma.vOCABULARY.count({ where: { word: { startsWith: prefix } } }),
  ]);
  return users + sets + vocabulary;
}
