import assert from "node:assert/strict";
import test from "node:test";
import { createLearningRepository } from "../../src/repositories/learning-repository.js";
import { createLearningService } from "../../src/services/learning-service.js";

const LEARNER = "10000000-0000-4000-8000-000000000001";
const OTHER = "10000000-0000-4000-8000-000000000002";
const NOW = new Date("2026-11-30T08:00:00Z");
const LEARNED = { status: "LEARNED", interval_days: 1, next_review_at: new Date("2026-12-01T08:00:00Z") };
const DUE = { ...LEARNED, next_review_at: NOW };
const LEARNING = { status: "LEARNING", interval_days: null, next_review_at: null };
const LEGACY_DUE = { ...LEARNING, status: "NEEDS_REVIEW" };
const LOCKED_PUBLIC = { is_public: true, cefr_level: "C1" };
const LEGACY_PUBLIC = { is_public: true, cefr_level: null };
const OWN_PRIVATE = { is_public: false, owner_id: LEARNER };
const FOREIGN_PRIVATE = { is_public: false, owner_id: OTHER };
const LIBRARY = { scope: "library" };

test("library applies one membership-existence predicate to summary, status totals and ordered pages", async () => {
  const { service, reads } = fixture();
  const response = await service.getLearningProgress(LEARNER, LIBRARY);
  assert.deepEqual(response.summary, { total_started: 5, learned: 2, learning: 1, needs_review: 2 });
  assert.deepEqual(identities(response), ["01", "02", "03", "04", "07"]);
  assert.equal(response.pagination.total_items, 5);
  assert.deepEqual(response.items.slice(0, 2).map(({ vocabulary }) => vocabulary.word), ["same", "same"]);

  const page = await service.getLearningProgress(LEARNER, { ...LIBRARY, status: "NEEDS_REVIEW", page: "2", page_size: "1" });
  assert.deepEqual(page.summary, response.summary);
  assert.deepEqual(page.pagination, { page: 2, page_size: 1, total_items: 2, total_pages: 2 });
  assert.deepEqual(page.filter, { status: "NEEDS_REVIEW" });
  assert.deepEqual(identities(page), ["04"]);
  assert.deepEqual(page.items.map(({ status }) => status), ["NEEDS_REVIEW"]);
  assert.deepEqual(reads.at(-1).map(({ operation }) => operation), ["summary", "count", "page"]);
  const expectedScope = {
    user_id: LEARNER,
    vocabulary: { vocabulary_items: { some: {
      vocabulary_set: { OR: [{ is_public: true }, { is_public: false, owner_id: LEARNER }] },
    } } },
  };
  for (const { args } of reads.at(-1)) {
    const { OR, ...membershipScope } = args.where;
    assert.deepEqual(membershipScope, expectedScope);
    if (OR) assert.deepEqual(OR[1].next_review_at.lte, NOW);
  }
  for (const [status, expected] of [["LEARNED", ["01", "07"]], ["LEARNING", ["02"]], ["NEEDS_REVIEW", ["03", "04"]]]) {
    const filtered = await service.getLearningProgress(LEARNER, { ...LIBRARY, status });
    assert.deepEqual(filtered.summary, response.summary);
    assert.equal(filtered.pagination.total_items, expected.length);
    assert.deepEqual(identities(filtered), expected);
    assert.ok(filtered.items.every((item) => item.status === status));
  }
});

test("membership removal and exact-ID reattachment only change visibility in the library view", async () => {
  const { service, memberships } = fixture();
  const before = await service.getLearningProgress(LEARNER, {});
  assert.deepEqual(before.summary, { total_started: 7, learned: 2, learning: 2, needs_review: 3 });
  assert.deepEqual(identities(before), ["01", "02", "03", "04", "05", "06", "07"]);

  memberships.set("01", [LOCKED_PUBLIC]);
  assert.ok(identities(await service.getLearningProgress(LEARNER, LIBRARY)).includes("01"));
  memberships.set("01", []);
  assert.ok(!identities(await service.getLearningProgress(LEARNER, LIBRARY)).includes("01"));

  const initialPrivate = (await service.getLearningProgress(LEARNER, LIBRARY)).items.find(({ vocabulary }) => vocabulary.id === "02");
  memberships.set("02", [FOREIGN_PRIVATE]);
  const removed = await service.getLearningProgress(LEARNER, LIBRARY);
  assert.ok(!identities(removed).includes("02"));
  assert.deepEqual(await service.getLearningProgress(LEARNER, {}), before);

  memberships.set("02", [OWN_PRIVATE, FOREIGN_PRIVATE]);
  const restored = await service.getLearningProgress(LEARNER, LIBRARY);
  assert.deepEqual(restored.items.find(({ vocabulary }) => vocabulary.id === "02"), initialPrivate);
  assert.equal(restored.pagination.total_items, removed.pagination.total_items + 1);
  assert.deepEqual(restored.xp_level, before.xp_level);
  assert.deepEqual(restored.streak_activity_7d, before.streak_activity_7d);
});

test("library scope never reads another learner's Progress or treats their private Sets as owned", async () => {
  const { service, reads, memberships } = fixture();
  assert.deepEqual(identities(await service.getLearningProgress(OTHER, LIBRARY)), ["06", "08"]);
  assert.ok(reads.at(-1).every(({ args }) => args.where.user_id === OTHER));
  for (const id of memberships.keys()) memberships.set(id, [FOREIGN_PRIVATE]);
  const empty = await service.getLearningProgress(LEARNER, LIBRARY);
  assert.deepEqual(empty.summary, { total_started: 0, learned: 0, learning: 0, needs_review: 0 });
  assert.deepEqual(empty.items, []);
  assert.deepEqual(empty.pagination, { page: 1, page_size: 20, total_items: 0, total_pages: 0 });
  assert.equal((await service.getLearningProgress(LEARNER, {})).summary.total_started, 7);
});

test("unsupported, malformed and repeated scopes follow Progress validation before any reads", async () => {
  const { service, reads } = fixture();
  for (const scope of ["", "history", "Library", " library ", ["library", "library"], { value: "library" }, null, undefined]) {
    await assert.rejects(service.getLearningProgress(LEARNER, { scope }), { code: "VALIDATION_ERROR" });
  }
  for (const query of [{ ...LIBRARY, user_id: OTHER }, { ...LIBRARY, search: "same" }]) {
    await assert.rejects(service.getLearningProgress(LEARNER, query), { code: "VALIDATION_ERROR" });
  }
  assert.deepEqual(reads, []);
});

function identities(response) {
  return response.items.map(({ vocabulary }) => vocabulary.id);
}

function fixture() {
  const memberships = new Map([
    ["01", [LOCKED_PUBLIC, OWN_PRIVATE]], ["02", [OWN_PRIVATE]],
    ["03", [OWN_PRIVATE]], ["04", [LOCKED_PUBLIC]], ["05", []],
    ["06", [FOREIGN_PRIVATE]], ["07", [LEGACY_PUBLIC]], ["08", [LOCKED_PUBLIC]],
  ]);
  const progress = [
    row(LEARNER, "01", LEARNED), row(LEARNER, "02", LEARNING),
    row(LEARNER, "03", DUE), row(LEARNER, "04", LEGACY_DUE),
    row(LEARNER, "05", DUE), row(LEARNER, "06", LEARNING), row(LEARNER, "07", LEARNED),
    row(OTHER, "06", LEARNED), row(OTHER, "08", LEARNING),
  ];
  const reads = [];
  const repository = createLearningRepository({
    async $transaction(callback, options) {
      assert.equal(options.isolationLevel, "RepeatableRead");
      const snapshot = new Map(memberships);
      const calls = [];
      reads.push(calls);
      function select(args) {
        return progress.filter((item) => matches({
          ...item,
          vocabulary: {
            ...item.vocabulary,
            vocabulary_items: snapshot.get(item.vocabulary.id).map((vocabulary_set) => ({ vocabulary_set })),
          },
        }, args.where));
      }
      return callback({
        lEARNING_PROGRESS: {
          async findMany(args) {
            const operation = args.take === undefined ? "summary" : "page";
            calls.push({ operation, args });
            if (operation === "summary") return select(args);
            assert.deepEqual(args.orderBy, [
              { last_reviewed_at: { sort: "desc", nulls: "last" } }, { created_at: "desc" }, { id: "asc" },
            ]);
            return select(args).slice(args.skip, args.skip + args.take);
          },
          async count(args) {
            calls.push({ operation: "count", args });
            return select(args).length;
          },
        },
        uSER: { findUnique: async () => ({ total_xp: 75 }) },
      });
    },
  });
  const service = createLearningService({
    learningRepository: repository,
    createStreakRepository: () => ({ listActivityDatesThrough: async () => ["2026-11-30"] }),
    now: () => NOW,
  });
  return { service, reads, memberships };
}

function row(user_id, id, progress) {
  return { user_id, vocabulary: { id, word: "same", phonetic: null }, review_count: 1, last_reviewed_at: NOW, ...progress };
}

// Evaluates the repository's limited Prisma criteria against fixtures without a database.
function matches(row, where) {
  return Object.entries(where).every(([field, condition]) => {
    if (field === "OR") return condition.some((branch) => matches(row, branch));
    const value = row[field];
    if (condition === null || typeof condition !== "object") return value === condition;
    if (condition.some) return value.some((entry) => matches(entry, condition.some));
    if (condition.in) return condition.in.includes(value);
    if (condition.notIn) return value !== null && !condition.notIn.includes(value);
    if (condition.lte) return value !== null && value <= condition.lte;
    if (condition.gt) return value !== null && value > condition.gt;
    return matches(value, condition);
  });
}
