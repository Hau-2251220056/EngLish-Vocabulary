import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import cookieParser from "cookie-parser";
import { projectNotificationEvents, streakQueryStart, VISIBILITY_MS } from "../../src/services/learner-notification-domain.js";
import { createLearnerNotificationService } from "../../src/services/learner-notification-service.js";
import { createLearnerNotificationRepository } from "../../src/repositories/learner-notification-repository.js";
import { Prisma } from "../../src/generated/prisma/client.ts";
import { createLearnerNotificationController } from "../../src/controllers/learner-notification-controller.js";
import { createLearnerNotificationRouter } from "../../src/routes/learner-notification-routes.js";
import { createAuthenticationMiddleware } from "../../src/middleware/authentication-middleware.js";
import { createRoleAuthorizationMiddleware } from "../../src/middleware/role-authorization-middleware.js";

const now = new Date("2026-11-27T12:00:00.000Z");
const activation = "2026-11-01T00:00:00Z";
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const days = (...dates) => dates.map((day) => ({ day, qualified_at: new Date(`${day}T12:00:00+07:00`) }));
function events(streak, instant = now, cutoff = activation, progressDates = []) {
  return projectNotificationEvents({ days: streak, now: instant, eligibleSince: new Date(cutoff), progressDates });
}

test("positive streak interruptions respect Vietnam midnight and survive a new run", () => {
  for (const count of [1, 2, 9]) {
    const streak = days(...Array.from({ length: count }, (_, i) => `2026-11-${String(20 - count + i + 1).padStart(2, "0")}`));
    const at = (instant) => events(streak, new Date(instant)).filter((row) => row.type === "STREAK_INTERRUPTED");
    assert.equal(at("2026-11-21T16:59:59.999Z").length, 0);
    const [interrupted] = at("2026-11-21T17:00:00.000Z");
    assert.equal(interrupted.event_key, "2026-11-20");
    assert.deepEqual(interrupted.payload, { lost_streak_days: count });
    assert.equal(events([...streak, ...days("2026-11-23")]).filter((row) => row.type === "STREAK_INTERRUPTED").length, 2);
  }
  assert.deepEqual(events([]), []);
});

test("the historical prefix extends the interrupted run without changing milestone projection", () => {
  const eligibleSince = new Date("2026-11-20T00:00:00Z");
  const start = new Date(`${streakQueryStart(eligibleSince)}T00:00:00Z`);
  const firstRun = Array.from({ length: 33 }, (_, i) => new Date(+start + i * 86_400_000).toISOString().slice(0, 10));
  const history = days(...firstRun, "2026-11-25", "2026-11-26", "2026-11-27");
  const project = (priorRunLength) => projectNotificationEvents({
    days: history, now, eligibleSince, progressDates: [], priorRunLength,
  });
  const interruption = (items) => items.find(({ type }) => type === "STREAK_INTERRUPTED");
  assert.deepEqual(interruption(project(11)).payload, { lost_streak_days: 44 });
  assert.deepEqual(interruption(project(0)).payload, { lost_streak_days: 33 });
  for (const unknown of [undefined, null, -1, 1.5, "11"]) {
    assert.deepEqual(interruption(project(unknown)).payload, {});
  }
  const milestones = (items) => items.filter(({ type }) => type === "STREAK_MILESTONE");
  assert.deepEqual(milestones(project(11)), milestones(project(0)));
  assert.deepEqual(milestones(project(11)).map(({ payload }) => payload.days), [3]);
});

test("streak and vocabulary thresholds are independent and post-cutoff only", () => {
  const streak = days(...Array.from({ length: 30 }, (_, i) => `2026-10-${String(i + 1).padStart(2, "0")}`));
  const eligible = "2026-10-01T00:00:00Z";
  const rows = events(streak, now, eligible, [
    "2026-09-30T05:00:00Z", ...Array(5).fill("2026-11-02T05:00:00Z"),
  ]);
  assert.deepEqual(rows.filter((row) => row.type === "STREAK_MILESTONE").map((row) => row.payload.days), [3, 7, 14, 30]);
  assert.deepEqual(rows.filter((row) => row.type === "VOCABULARY_MILESTONE").map((row) => row.payload.started), [50, 100, 250, 500, 1000]);
  assert.deepEqual(events(streak, now, activation).filter((row) => row.type === "STREAK_MILESTONE"), []);
  assert.equal(streakQueryStart(new Date("2026-11-01T12:00:00Z")), "2026-10-02");
});

test("historical warm-up does not create new milestones for an uninterrupted streak", () => {
  const cutoff = "2026-11-25T00:00:00.000Z";
  const first = new Date("2026-10-26T00:00:00.000Z");
  const streak = days(...Array.from({ length: 33 }, (_, i) => {
    const date = new Date(+first + i * 86_400_000);
    return date.toISOString().slice(0, 10);
  }));
  assert.deepEqual(events(streak, now, cutoff), []);
  const thirdDay = days("2026-11-24", "2026-11-25", "2026-11-26");
  assert.equal(events(thirdDay, now, "2026-11-26T05:00:00.000Z").some((event) => event.payload.days === 3), true);
  assert.equal(events(thirdDay, now, "2026-11-26T05:00:00.001Z").some((event) => event.payload.days === 3), false);
});

function createMemoryRepo() {
  const data = [];
  let pending = Promise.resolve();
  const visible = (owner, { since, day, reviewDue }) => data.filter((row) => row.user_id === owner
    && row.occurred_at >= since
    && (row.type !== "REVIEW_DUE" || (reviewDue && row.event_key === day && row.payload.resolved !== true)));
  const sorted = (rows) => rows.sort((a, b) => b.occurred_at - a.occurred_at || b.id.localeCompare(a.id));
  const repo = {
    data,
    transact(fn) {
      const operation = pending.then(() => fn(repo, repo));
      pending = operation.catch(() => {});
      return operation;
    },
    lockRefresh: async () => {},
    async reconcileReviewDue(owner, day, instant, count) {
      const row = data.find((item) => item.user_id === owner && item.type === "REVIEW_DUE" && item.event_key === day);
      if (count === 0) {
        if (row) row.payload = { ...row.payload, resolved: true };
      } else if (row) {
        row.payload = { due_count: count };
      } else {
        await repo.insert(owner, [{ type: "REVIEW_DUE", event_key: day, occurred_at: instant, payload: { due_count: count } }]);
      }
    },
    sources: async () => ({ days: days("2026-11-23", "2026-11-24", "2026-11-25"), progressDates: [] }),
    insert: async (owner, source) => {
      for (const event of source) {
        if (!data.some((row) => row.user_id === owner && row.type === event.type && row.event_key === event.event_key)) {
          data.push({ ...event, user_id: owner, id: id(200 + data.length), read_at: null });
        }
      }
    },
    async page(owner, since, cursor, limit) {
      const rows = sorted(visible(owner, since));
      const items = rows.filter((row) => !cursor || row.occurred_at < cursor.at
        || (+row.occurred_at === +cursor.at && row.id < cursor.id)).slice(0, limit);
      return { items, unread_count: await repo.unreadCount(owner, since) };
    },
    unreadCount: async (owner, since) => visible(owner, since).filter((row) => !row.read_at).length,
    async markOne(owner, id, since, instant) {
      const item = visible(owner, since).find((row) => row.id === id);
      if (!item) return null;
      item.read_at ??= instant;
      return { id, read_at: item.read_at };
    },
    async markAll(owner, since, instant) {
      for (const item of visible(owner, since)) item.read_at ??= instant;
    },
  };
  return repo;
}

test("refresh preserves the original interruption payload and read state after a new streak", async () => {
  const repo = createMemoryRepo();
  const userId = id(1);
  const legacy = { id: id(99), user_id: userId, type: "STREAK_INTERRUPTED",
    event_key: "2026-11-19", occurred_at: new Date("2026-11-20T17:00:00Z"), payload: {}, read_at: now };
  repo.data.push(legacy);
  const previousRuns = days("2026-11-18", "2026-11-19", "2026-11-21", "2026-11-22", "2026-11-23");
  repo.sources = async () => ({ days: previousRuns, progressDates: [] });
  const service = createLearnerNotificationService({ repository: repo, readDueCount: async () => 0,
    activatedAt: activation, now: () => now });
  const first = await service.refresh(userId, { limit: "10" });
  const reminder = first.items.find(({ type, event_key }) => type === "STREAK_INTERRUPTED" && event_key === "2026-11-23");
  assert.deepEqual(reminder.payload, { lost_streak_days: 3 });
  await service.markOne(userId, reminder.id);
  previousRuns.push(...days("2026-11-26", "2026-11-27"));
  await Promise.all([service.refresh(userId, {}), service.refresh(userId, {})]);
  assert.deepEqual(legacy.payload, {});
  assert.equal(legacy.read_at, now);
  const matching = repo.data.filter(({ type, event_key }) => type === "STREAK_INTERRUPTED" && event_key === "2026-11-23");
  assert.deepEqual(matching.map(({ id: rowId, read_at, payload }) => [rowId, read_at, payload]), [
    [reminder.id, now, { lost_streak_days: 3 }],
  ]);
});

test("mock concurrent refresh and replay dedupe, honor visibility, paginate ties and read unseen pages", async () => {
  const repo = createMemoryRepo();
  const service = createLearnerNotificationService({ repository: repo, readDueCount: async () => 0, activatedAt: activation, now: () => now });
  await Promise.all([service.refresh(id(1), {}), service.refresh(id(1), {}), service.refresh(id(1), {})]);
  assert.equal(repo.data.length, 2);
  for (let i = 1; i <= 9; i++) repo.data.push({
    id: id(300 + i), user_id: id(1), type: "VOCABULARY_MILESTONE", occurred_at: now, read_at: null,
  });
  repo.data.push({ id: id(7), user_id: id(1), occurred_at: new Date("2026-01-01"), read_at: null });
  const first = await service.list(id(1), {});
  assert.equal(first.items.length, 3);
  assert.equal(first.has_more, true);
  assert.equal(first.unread_count, 11);
  const next = await service.list(id(1), { cursor: first.next_cursor, limit: "3" });
  assert.equal(next.items.length, 3);
  const last = await service.list(id(1), { cursor: next.next_cursor, limit: "50" });
  assert.equal(last.items.length, 5);
  assert.equal(last.has_more, false);
  assert.equal(last.next_cursor, null);
  assert.equal(new Set([...first.items, ...next.items, ...last.items].map((row) => row.id)).size, 11);
  assert.deepEqual(await service.markOne(id(1), id(309)), await service.markOne(id(1), id(309)));
  assert.equal((await service.markAll(id(1))).unread_count, 0);
  assert.equal((await service.markAll(id(1))).unread_count, 0);
  assert.equal(repo.data.find((row) => row.id === id(7)).read_at, null);
  assert.throws(() => service.list(id(1), { limit: "51" }), /Invalid/);
  assert.throws(() => service.list(id(1), { cursor: "broken" }), /Invalid/);
});

test("missing activation prevents generation and source failure is isolated to refresh", async () => {
  const repo = createMemoryRepo();
  const enabled = createLearnerNotificationService({ repository: repo, readDueCount: async () => 0, activatedAt: activation, now: () => now });
  const disabled = createLearnerNotificationService({ repository: repo, now: () => now });
  assert.equal((await disabled.refresh(id(1), {})).items.length, 0);
  repo.sources = async () => { throw new Error("fixture notification source failure"); };
  await assert.rejects(enabled.refresh(id(1), {}), /fixture/);
  assert.equal((await enabled.list(id(1), {})).unread_count, 0);
});

test("visibility includes the 90-day boundary while older dedupe rows remain stored", async () => {
  const repo = createMemoryRepo();
  const service = createLearnerNotificationService({ repository: repo, now: () => now });
  for (const ms of [0, 1]) repo.data.push({
    id: id(10 + ms), user_id: id(1), type: "STREAK_INTERRUPTED",
    event_key: String(ms), occurred_at: new Date(+now - VISIBILITY_MS - ms), read_at: null,
  });
  assert.equal((await service.list(id(1), {})).unread_count, 1);
  await service.markAll(id(1));
  assert.equal(repo.data.length, 2);
  assert.equal(repo.data[1].read_at, null);
});

test("review reminder keeps daily identity and read state through resolution, reappearance and Vietnam rollover", async () => {
  const repo = createMemoryRepo();
  let instant = new Date("2026-11-27T16:59:59.000Z");
  const firstInstant = instant;
  let count = 0;
  const service = createLearnerNotificationService({
    repository: repo, activatedAt: activation, now: () => instant,
    readDueCount: async (tx, userId, evaluatedAt) => {
      assert.equal(tx, repo);
      assert.equal(userId, id(1));
      assert.equal(evaluatedAt, instant);
      return count;
    },
  });
  const reminders = (page) => page.items.filter(({ type }) => type === "REVIEW_DUE");
  assert.deepEqual(reminders(await service.refresh(id(1), {}, true)), []);
  count = 5;
  const pages = await Promise.all(Array.from({ length: 3 }, () => service.refresh(id(1), {}, true)));
  const [first] = reminders(pages[0]);
  assert.ok(pages.every((page) => reminders(page)[0].id === first.id));
  assert.equal(first.read_at, null);
  assert.deepEqual(first.payload, { due_count: 5 });
  assert.equal(first.event_key, "2026-11-27");
  assert.equal(reminders(await service.list(id(2), {}, true)).length, 0);
  await assert.rejects(service.markOne(id(2), first.id, true), { status: 404 });
  await service.markOne(id(1), first.id, true);

  instant = new Date("2026-11-27T16:59:59.999Z");
  count = 2;
  const [updated] = reminders(await service.refresh(id(1), {}, true));
  assert.equal(updated.id, first.id);
  assert.equal(updated.occurred_at, firstInstant);
  assert.equal(updated.read_at, firstInstant);
  assert.deepEqual(updated.payload, { due_count: 2 });
  count = 0;
  assert.deepEqual(reminders(await service.refresh(id(1), {}, true)), []);
  assert.equal(first.payload.resolved, true);
  await assert.rejects(service.markOne(id(1), first.id, true), { status: 404 });
  assert.equal((await service.markAll(id(1), true)).unread_count, 0);
  count = 9;
  const [reappearance] = reminders(await service.refresh(id(1), {}, true));
  assert.equal(reappearance.id, first.id);
  assert.equal(reappearance.read_at, firstInstant);

  instant = new Date("2026-11-27T17:00:00.000Z");
  assert.deepEqual(reminders(await service.list(id(1), {}, true)), []);
  const [tomorrow] = reminders(await service.refresh(id(1), {}, true));
  assert.notEqual(tomorrow.id, first.id);
  assert.equal(tomorrow.event_key, "2026-11-28");
  assert.equal(tomorrow.read_at, null);
  assert.equal((await service.list(id(1), { limit: "1" }, true)).unread_count, 1);
  assert.equal((await service.markAll(id(1), true)).unread_count, 0);
  assert.equal(first.read_at, firstInstant);
  assert.equal(repo.data.filter(({ type }) => type === "REVIEW_DUE").length, 2);
});

test("refresh captures time after locking and never resolves a reminder on source failure", async () => {
  const repo = createMemoryRepo();
  let instant = new Date("2026-11-27T16:59:59.999Z");
  let locked = false;
  let fail = false;
  repo.lockRefresh = async () => {
    locked = true;
    instant = new Date("2026-11-27T17:00:00.000Z");
  };
  const service = createLearnerNotificationService({
    repository: repo, activatedAt: activation, now: () => instant,
    readDueCount: async (_tx, _user, evaluatedAt) => {
      assert.ok(locked);
      assert.equal(evaluatedAt.toISOString(), "2026-11-27T17:00:00.000Z");
      if (fail) throw new Error("Review source unavailable");
      return 1;
    },
  });
  const disabled = createLearnerNotificationService({
    repository: repo, activatedAt: "2026-11-28T00:00:00Z", now: () => instant,
    readDueCount: async () => assert.fail("Activation should prevent evaluation"),
  });
  await disabled.refresh(id(1), {}, true);
  assert.equal(locked, false);
  const first = await service.refresh(id(1), {}, true);
  assert.equal(first.items[0].event_key, "2026-11-28");
  fail = true;
  repo.sources = async () => ({ days: [], progressDates: [now] });
  await assert.rejects(service.refresh(id(1), {}, true), /Review source unavailable/);
  const after = await service.list(id(1), {}, true);
  assert.deepEqual(after.items.find(({ type }) => type === "REVIEW_DUE"), first.items[0]);
  assert.ok(after.items.some(({ type }) => type === "VOCABULARY_MILESTONE"));
});

test("refresh holds the learner lock only through due reconciliation and reads the inbox after commit", async () => {
  const steps = [];
  const tx = {};
  const repo = {
    async lockRefresh() { steps.push("lock"); },
    async reconcileReviewDue() { steps.push("reconcile"); },
  };
  const service = createLearnerNotificationService({
    activatedAt: activation,
    now: () => now,
    repository: {
      async sources() { steps.push("legacy sources"); return { days: [], progressDates: [] }; },
      async insert() { steps.push("legacy commit"); },
      async transact(work) {
        steps.push("acquire");
        const result = await work(repo, tx);
        steps.push("commit");
        return result;
      },
      async page() {
        steps.push("page");
        return { items: [], unread_count: 0 };
      },
    },
    async readDueCount(transaction) {
      assert.equal(transaction, tx);
      steps.push("due count");
      return 0;
    },
  });
  await service.refresh(id(1), {}, true);
  assert.deepEqual(steps, ["legacy sources", "legacy commit", "acquire", "lock", "due count", "reconcile", "commit", "page"]);
});

test("an earlier request delayed in legacy projection evaluates after the newer reminder commit", async () => {
  const repo = createMemoryRepo();
  const originalSources = repo.sources;
  let releaseSources;
  const pendingSources = new Promise((resolve) => { releaseSources = resolve; });
  let sourceReads = 0;
  repo.sources = async (...args) => {
    if (++sourceReads === 1) await pendingSources;
    return originalSources(...args);
  };
  let instant = new Date("2026-11-27T16:59:59.999Z");
  const evaluated = [];
  const service = createLearnerNotificationService({
    repository: repo, activatedAt: activation, now: () => instant,
    readDueCount: async (_tx, _user, at) => {
      evaluated.push(at);
      return at.getTime() < Date.parse("2026-11-27T17:00:00Z") ? 1 : 2;
    },
  });
  const delayed = service.refresh(id(1), {}, true);
  instant = new Date("2026-11-27T17:00:00.000Z");
  const current = await service.refresh(id(1), {}, true);
  const reminder = current.items.find(({ type }) => type === "REVIEW_DUE");
  await service.markOne(id(1), reminder.id, true);
  instant = new Date("2026-11-27T17:00:00.001Z");
  releaseSources();
  const after = (await delayed).items.find(({ type }) => type === "REVIEW_DUE");
  assert.deepEqual(evaluated.map((at) => at.toISOString()), ["2026-11-27T17:00:00.000Z", "2026-11-27T17:00:00.001Z"]);
  assert.equal(after.id, reminder.id);
  assert.equal(after.payload.due_count, 2);
  assert.equal(after.read_at.toISOString(), "2026-11-27T17:00:00.000Z");
  assert.equal(repo.data.filter(({ type }) => type === "REVIEW_DUE").length, 1);
});

test("resolved and expired unread reminders stay stored and are excluded from read-all", async () => {
  const repo = createMemoryRepo();
  let instant = now;
  let count = 1;
  const service = createLearnerNotificationService({
    repository: repo, activatedAt: activation, now: () => instant, readDueCount: async () => count,
  });
  assert.equal((await service.refresh(id(1), {}, true)).unread_count, 3);
  const reminder = repo.data.find(({ type }) => type === "REVIEW_DUE");
  count = 0;
  assert.equal((await service.refresh(id(1), {}, true)).unread_count, 2);
  assert.equal((await service.markAll(id(1), true)).unread_count, 0);
  assert.equal(reminder.read_at, null);

  count = 1;
  assert.equal((await service.refresh(id(1), {}, true)).unread_count, 1);
  instant = new Date("2026-11-27T17:00:00Z");
  assert.equal((await service.list(id(1), {}, true)).unread_count, 0);
  assert.equal((await service.markAll(id(1), true)).unread_count, 0);
  assert.equal(reminder.read_at, null);
});

test("repository binds one visibility predicate across list, unread count and read mutations", async () => {
  const statements = [];
  const record = (strings, ...values) => {
    const statement = Prisma.sql(strings, ...values);
    statements.push(statement);
    return [{ count: 0, unread_count: 0, items: [] }];
  };
  const repo = createLearnerNotificationRepository({ $queryRaw: record, $executeRaw: record });
  const owner = id(1);
  for (const reviewDue of [false, true]) {
    const visibility = { since: new Date(+now - VISIBILITY_MS), day: "2026-11-27", reviewDue };
    statements.length = 0;
    await repo.page(owner, visibility, { at: now, id: id(9) }, 4);
    await repo.markOne(owner, id(3), visibility, now);
    await repo.markAll(owner, visibility, now);
    await repo.unreadCount(owner, visibility);
    assert.equal(statements.length, 5);
    for (const statement of statements) {
      assert.match(statement.text, /"type"::text <> 'REVIEW_DUE'\s+OR \(\$\d+::boolean AND "event_key" = \$\d+\s+AND NOT \("payload" @>/);
      assert.ok(statement.values.includes(owner));
      assert.ok(statement.values.includes(visibility.day));
      assert.ok(statement.values.includes(visibility.since));
      assert.ok(statement.values.includes(reviewDue));
    }
    assert.match(statements[0].text, /\("occurred_at", "id"\) < \(/);
    assert.equal(statements[0].values.filter((value) => value === reviewDue).length, 2);
  }
});

test("offline Express contract isolates legacy and capable clients while enforcing auth, role, origin and ownership", async () => {
  const repo = createMemoryRepo();
  let dueCount = 4;
  let evaluations = 0;
  const service = createLearnerNotificationService({
    repository: repo, activatedAt: activation, now: () => now,
    readDueCount: async () => { evaluations++; return dueCount; },
  });
  await repo.insert(id(1), [
    { type: "REVIEW_DUE", event_key: "2026-11-26", occurred_at: new Date("2026-11-26T10:00Z"), payload: { due_count: 2 } },
    { type: "REVIEW_DUE", event_key: "2026-11-25", occurred_at: new Date("2026-11-25T10:00Z"), payload: { due_count: 1, resolved: true } },
    { type: "VOCABULARY_MILESTONE", event_key: "25", occurred_at: new Date("2026-11-24T10:00Z"), payload: { started: 25 } },
  ]);
  const [previous, resolved, readLegacy] = repo.data;
  readLegacy.read_at = now;
  await repo.insert(id(2), [{ type: "REVIEW_DUE", event_key: "2026-11-27", occurred_at: now, payload: { due_count: 9 } }]);
  const foreign = repo.data.at(-1);
  const app = express();
  app.use(cookieParser(), createLearnerNotificationRouter({
    controller: createLearnerNotificationController(service),
    authenticationMiddleware: createAuthenticationMiddleware({
      authenticationService: { getCurrentUser: async (token) => ({
        id: token === "other" ? id(2) : id(1), role: token === "admin" ? "ADMIN" : "USER",
      }) },
    }),
    userAuthorizationMiddleware: createRoleAuthorizationMiddleware({ allowedRoles: ["USER"] }),
  }));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const send = async (path, token, options = {}) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
        ...options, headers: { ...(token ? { Cookie: `session_id=${token}` } : {}), ...options.headers },
        signal: AbortSignal.timeout(4000),
      });
      const body = await response.json();
      return { status: response.status, body, cache: response.headers.get("cache-control") };
    };
    const capability = { "x-elvocab-review-due": "1" };
    const legacyHeaders = { "x-elvocab-notification": "1" };
    const headers = { ...legacyHeaders, ...capability };
    const list = (query = "", headers) => send("/" + query, "user", { headers });
    const refresh = (headers) => send("/refresh?limit=1", "user", { method: "POST", headers });
    const markOne = (item, headers) => send(`/${item.id}/read`, "user", { method: "PATCH", headers });
    const markAll = (headers) => send("/read-all", "user", { method: "POST", headers });
    assert.equal((await send("/", null, { headers: capability })).status, 401);
    assert.equal((await send("/", "admin", { headers: capability })).status, 403);
    assert.equal((await refresh(capability)).status, 403);
    assert.equal((await refresh({ ...headers, "sec-fetch-site": "same-site" })).status, 403);
    const oldFirst = await refresh(legacyHeaders);
    assert.equal(oldFirst.status, 200);
    assert.equal(oldFirst.body.data.unread_count, 2);
    assert.equal(oldFirst.body.data.items[0].type, "STREAK_INTERRUPTED");
    assert.equal(evaluations, 0);

    const refreshed = await refresh(headers);
    assert.equal(refreshed.status, 200);
    assert.match(refreshed.cache, /no-store/);
    const item = refreshed.body.data.items[0];
    assert.equal(item.type, "REVIEW_DUE");
    assert.deepEqual(item.payload, { due_count: 4 });
    assert.equal(refreshed.body.data.unread_count, 3);
    const row = repo.data.find(({ id }) => id === item.id);
    const capableTail = (await list(`?cursor=${refreshed.body.data.next_cursor}`, capability)).body.data;
    assert.equal(capableTail.unread_count, 3);
    assert.deepEqual(capableTail.items.map(({ type }) => type), ["STREAK_INTERRUPTED", "STREAK_MILESTONE", "VOCABULARY_MILESTONE"]);
    const oldPage = (await list("?limit=1")).body.data;
    assert.deepEqual(oldPage, oldFirst.body.data);
    const oldTail = (await list(`?cursor=${oldPage.next_cursor}`)).body.data;
    assert.equal(oldTail.unread_count, 2);
    assert.deepEqual(oldTail.items.map(({ type }) => type), ["STREAK_MILESTONE", "VOCABULARY_MILESTONE"]);
    for (const value of ["0", "01", "true", "1, 1", "1, 0", ""]) {
      assert.deepEqual((await refresh({ ...legacyHeaders, "x-elvocab-review-due": value })).body.data, oldPage);
    }
    assert.equal(evaluations, 1);
    assert.equal((await markOne(item, legacyHeaders)).body.error.code, "NOTIFICATION_NOT_FOUND");
    assert.equal((await markOne(foreign, headers)).status, 404);
    assert.equal((await markOne(previous, headers)).status, 404);
    assert.equal((await markOne(resolved, headers)).status, 404);
    assert.equal((await send(`/${item.id}/read`, "other", { method: "PATCH", headers })).status, 404);
    assert.equal((await markAll(legacyHeaders)).body.data.unread_count, 0);
    assert.equal(row.read_at, null);
    dueCount = 0;
    assert.equal((await refresh(legacyHeaders)).status, 200);
    assert.deepEqual(row.payload, { due_count: 4 });
    assert.equal((await refresh(headers)).body.data.unread_count, 0);
    assert.equal((await markOne(item, headers)).status, 404);
    dueCount = 5;
    const restored = (await refresh(headers)).body.data.items[0];
    assert.equal(restored.id, item.id);
    assert.deepEqual(restored.payload, { due_count: 5 });
    assert.equal((await markOne(item, headers)).body.data.unread_count, 0);
    dueCount = 7;
    const updated = (await refresh(headers)).body.data.items[0];
    assert.equal(updated.id, item.id);
    assert.equal(updated.read_at, now.toISOString());
    assert.deepEqual(updated.payload, { due_count: 7 });
    assert.equal((await markAll(headers)).body.data.unread_count, 0);
    for (const hidden of [previous, resolved, foreign]) assert.equal(hidden.read_at, null);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
