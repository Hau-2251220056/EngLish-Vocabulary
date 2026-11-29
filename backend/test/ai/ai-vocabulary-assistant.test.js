import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createApp } from "../../src/create-app.js";
import { createAiVocabularyRepository } from "../../src/repositories/ai-vocabulary-repository.js";
import { createAiRateLimiter } from "../../src/services/ai-rate-limiter.js";
import { createAiService, createExplanationEligibilityProjection } from "../../src/services/ai-service.js";
import { AiError, createGeminiProvider } from "../../src/services/gemini-provider.js";

const id = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const userId = id(1);
const set = { kind: "set", set_id: id(2) };
const global = { kind: "global_review", session_id: id(3) };
const input = { vocabulary_id: id(4), meaning_id: id(5), context: set };
const primary = { id: id(5), part_of_speech: "noun", meaning_vi: "cuộc phỏng vấn", cefr_level: "A2" };
const alternate = { id: id(6), part_of_speech: "verb", meaning_vi: "phỏng vấn", cefr_level: "B1" };
const vocabulary = { id: id(4), word: "interview", owner_id: null, meanings: [alternate, primary], private_label: "never send" };
const explanation = { usage: { contexts: ["Tìm việc"], confusables: [], common_errors: [] }, expansion: { collocations: ["job interview"], examples: [{ en: "I have an interview.", vi: "Tôi có một cuộc phỏng vấn." }] }, memory: { tip: "Nhớ cùng từ job." } };

function harness({ row = vocabulary, generate = async () => explanation, logger, permitsSense } = {}) {
  const calls = [];
  const limiter = createAiRateLimiter();
  const provider = { generateStructured: async (request) => { calls.push(["provider", request]); return generate(request); } };
  const service = createAiService({
    limiter, logger, explanationProvider: provider, provider, permitsSense,
    repository: { findExplanationVocabulary: async (query) => { calls.push(["read", query]); return row; }, findCandidates: async () => [] },
  });
  return { service, limiter, calls, request: (value = input, signal = new AbortController().signal) => service.explainVocabulary({ userId, input: value, signal }) };
}

test("one request explains exactly the displayed sense using minimal vocabulary data", async () => {
  const { calls, request } = harness();
  assert.deepEqual(await request(), explanation);
  assert.deepEqual(calls[0], ["read", { userId, vocabularyId: input.vocabulary_id, context: set }]);
  assert.deepEqual(calls[1][1].data, { word: "interview", part_of_speech: "noun", meaning_vi: "cuộc phỏng vấn" });
  assert.equal("cefr_level" in calls[1][1].data, false);
  assert.match(calls[1][1].instruction, /diacritics/i);
  assert.doesNotMatch(calls[1][1].instruction, /CEFR/);
  assert.equal(calls[1][1].maxOutputTokens, 1024);
  assert.equal(calls.length, 2);
});

test("lexical approval applies before dispatch and before advertising an eligible explanation", async () => {
  const permitsSense = (wordId, senseId, data) => wordId === vocabulary.id && senseId === primary.id
    && data.meaning_vi === primary.meaning_vi && data.cefr_level === primary.cefr_level;
  const updated = { ...vocabulary, meanings: [alternate, { ...primary, meaning_vi: "changed" }] };
  const denied = harness({ row: updated, permitsSense });
  await assert.rejects(denied.request(), { code: "AI_CONTEXT_NOT_FOUND" });
  assert.deepEqual(denied.calls.map(([kind]) => kind), ["read"]);
  const wrongCefr = { ...vocabulary, meanings: [alternate, { ...primary, cefr_level: "B2" }] };
  await assert.rejects(harness({ row: wrongCefr, permitsSense }).request(), { code: "AI_CONTEXT_NOT_FOUND" });
  const decorate = createExplanationEligibilityProjection({ findCanonicalIds: async () => [vocabulary.id] }, null, permitsSense);
  assert.equal((await decorate({ cards: [updated] })).cards[0].meanings[1].ai_explanation_eligible, undefined);
  assert.equal((await decorate({ cards: [wrongCefr] })).cards[0].meanings[1].ai_explanation_eligible, undefined);
  assert.equal((await decorate({ cards: [vocabulary] })).cards[0].meanings[1].ai_explanation_eligible, true);
});

test("rejects arbitrary client data, malformed UUID shape or mixed contexts before reading", async () => {
  const { request, calls } = harness();
  for (const candidate of [{ ...input, word: "forged" }, { ...input, meaning_id: [id(5)] }, { ...input, context: { ...set, session_id: global.session_id } }]) {
    await assert.rejects(request(candidate), { code: "AI_INVALID_INPUT" });
  }
  assert.deepEqual(calls, []);
});

test("rejects forged vocabulary, non-displayed meaning, inaccessible and private vocabulary", async () => {
  const { request, calls } = harness();
  await assert.rejects(request({ ...input, vocabulary_id: id(90) }), { code: "AI_CONTEXT_NOT_FOUND" });
  await assert.rejects(request({ ...input, meaning_id: alternate.id }), { code: "AI_CONTEXT_NOT_FOUND" });
  assert.equal(calls.some(([kind]) => kind === "provider"), false);
  await assert.rejects(harness({ row: null }).request(), { code: "AI_CONTEXT_NOT_FOUND" });
  await assert.rejects(harness({ row: { ...vocabulary, owner_id: userId } }).request(), { code: "AI_CONTEXT_NOT_FOUND" });
});

test("enforces structured response, array caps, string caps and no extra fields", async () => {
  for (const result of [null, { ...explanation, more: [] }, { ...explanation, memory: { tip: "x".repeat(241) } }, { ...explanation, usage: { ...explanation.usage, contexts: ["1", "2", "3", "4"] } }, { ...explanation, expansion: { ...explanation.expansion, examples: [{ en: "English", vi: " " }] } }]) {
    await assert.rejects(harness({ generate: () => result }).request(), { code: "AI_INVALID_PROVIDER_OUTPUT" });
  }
});

test("generator and assistant share the in-flight and rolling USER budget", async () => {
  const started = Promise.withResolvers();
  const abort = new AbortController();
  const { request, service } = harness({ generate: () => { started.resolve(); return new Promise(() => {}); } });
  const draft = { userId, input: { prompt: "interview", cefr_level: "A2", count: 10 }, signal: new AbortController().signal };
  const pending = request(input, abort.signal);
  await started.promise;
  await assert.rejects(service.generateSetDraft(draft), { code: "AI_RATE_LIMITED" });
  abort.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal((await service.generateSetDraft(draft)).status, "empty");
  assert.equal((await service.generateSetDraft(draft)).status, "empty");
  await assert.rejects(request(), { code: "AI_RATE_LIMITED" });
});

test("timeout and upstream 429 release in-flight; admission and logs exclude private values", async () => {
  const events = [];
  let index = 0;
  const { request } = harness({ logger: { info: (entry) => events.push(entry) }, generate: () => {
    index += 1;
    if (index === 1) throw new AiError("AI_TIMEOUT");
    if (index === 2) throw new AiError("AI_RATE_LIMITED", "15");
    return explanation;
  } });
  await assert.rejects(request(), { code: "AI_TIMEOUT" });
  await assert.rejects(request(), { code: "AI_RATE_LIMITED", retryAfter: "15" });
  assert.deepEqual(await request(), explanation);
  assert.equal(index, 3);
  assert.doesNotMatch(JSON.stringify(events), /interview|never send|10000000/);
});

test("eligibility flags only the canonical displayed sense and fails without changing learning data", async () => {
  const base = { cards: [{ id: vocabulary.id, word: vocabulary.word, meanings: vocabulary.meanings }, { id: id(12), word: "private", meanings: [primary] }] };
  const decorate = createExplanationEligibilityProjection({ findCanonicalIds: async () => [vocabulary.id] });
  const projected = await decorate(base);
  assert.equal(projected.cards[0].meanings[0].ai_explanation_eligible, undefined);
  assert.equal(projected.cards[0].meanings[1].ai_explanation_eligible, true);
  assert.equal(projected.cards[1], base.cards[1]);
  const unavailable = createExplanationEligibilityProjection({ findCanonicalIds() { throw new Error("private details"); } });
  assert.equal(await unavailable(base), base);
});

test("read-only repository checks set ownership and membership and reuses CEFR authorization", async () => {
  const raw = [];
  const tx = { $executeRaw: (sql) => raw.push(sql.join("")), vOCABULARY_SET: { findFirst: async ({ where }) => {
    assert.deepEqual(where, { id: set.set_id, OR: [{ is_public: true }, { is_public: false, owner_id: userId }], items: { some: { vocabulary_id: vocabulary.id } } });
    return { id: set.set_id };
  } }, vOCABULARY: { findFirst: async ({ where, select }) => {
    assert.deepEqual(where, { id: vocabulary.id, owner_id: null });
    assert.deepEqual(select.meanings.orderBy, [{ created_at: "asc" }, { id: "asc" }]);
    return vocabulary;
  } } };
  const prisma = { $transaction(callback, options) { assert.equal(options.isolationLevel, "RepeatableRead"); assert.equal(options.maxWait, 3000); assert.equal(options.timeout, 7000); return callback(tx); } };
  let locked = false;
  const repo = createAiVocabularyRepository(prisma, { authorizeSetActivity: async (client, user, setId, options) => {
    assert.equal(client, tx); assert.equal(user, userId); assert.equal(setId, set.set_id); assert.deepEqual(options, { readOnly: true });
    if (locked) throw new AiError("CEFR_LEVEL_LOCKED");
  } });
  const query = { userId, vocabularyId: vocabulary.id, context: set };
  assert.equal(await repo.findExplanationVocabulary(query), vocabulary);
  assert.deepEqual(raw, ["SET TRANSACTION READ ONLY", "SET LOCAL statement_timeout = '2s'", "SET LOCAL lock_timeout = '500ms'"]);
  locked = true;
  assert.equal(await repo.findExplanationVocabulary(query), null);
  tx.vOCABULARY_SET.findFirst = async () => null;
  assert.equal(await repo.findExplanationVocabulary(query), null);
});

test("Global Review requires owned active SRS snapshot and current vocabulary access", async () => {
  let session = { status: "ACTIVE", expires_at: "2026-12-01T00:00:00Z" };
  let reachable = true;
  const tx = { $executeRaw() {}, lEARNING_SESSION: { findFirst: async ({ where }) => {
    assert.deepEqual(where, { id: global.session_id, user_id: userId, scope: "GLOBAL", mode: "SRS", items: { some: { vocabulary_id: vocabulary.id } } });
    return session;
  } }, vOCABULARY: { findFirst: async () => vocabulary } };
  const repo = createAiVocabularyRepository({ $transaction: (callback) => callback(tx) }, { now: () => new Date("2026-11-27T00:00:00Z"), authorizeGlobalReview: async (_tx, user, items, options) => {
    assert.equal(user, userId); assert.deepEqual(items, [{ vocabulary_id: vocabulary.id }]); assert.deepEqual(options, { throwOnFailure: false });
    return reachable;
  } });
  const query = { userId, vocabularyId: vocabulary.id, context: global };
  assert.equal(await repo.findExplanationVocabulary(query), vocabulary);
  reachable = false;
  assert.equal(await repo.findExplanationVocabulary(query), null);
  reachable = true;
  session = { ...session, expires_at: "2026-11-26T00:00:00Z" };
  assert.equal(await repo.findExplanationVocabulary(query), null);
  session = null;
  assert.equal(await repo.findExplanationVocabulary(query), null);
});

test("HTTP Assistant independently activates only through mock composition for USER", async () => {
  const prisma = {
    cEFR_LEARNING_PASS: {}, cEFR_LEARNING_PASS_ITEM: {}, cEFR_LEARNING_PATH_STATE: {}, lEARNING_SESSION: {}, vOCABULARY_SET: {}, $queryRaw() { assert.fail("Unexpected SQL"); },
    aUTH_SESSION: { findUnique: async () => ({ expires_at: new Date(Date.now() + 60_000), user: { id: userId, role, is_active: true } }) },
  };
  let role = "USER";
  const app = createApp({ prisma, loginAbuseSecret: "fixture-only-".repeat(3), aiDevelopment: {
    env: { AI_VOCABULARY_ASSISTANT_ENABLED: "true" }, provider: { generateStructured: () => explanation },
    repository: { findExplanationVocabulary: async () => vocabulary },
  }, diagnosticLogger: { warn() {}, info() {} } });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const headers = { "content-type": "application/json", "x-elvocab-ai": "1" };
    const post = (path, value, cookie) => fetch(`${base}/api/ai/${path}`, { method: "POST", headers: { ...headers, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(value) });
    assert.equal((await post("vocabulary-explanations", input)).status, 401);
    role = "ADMIN";
    assert.equal((await post("vocabulary-explanations", input, "session_id=fixture")).status, 403);
    role = "USER";
    const identity = await fetch(`${base}/api/auth/me`, { headers: { cookie: "session_id=fixture" } });
    assert.deepEqual((await identity.json()).data.capabilities, { ai_set_generator: false, ai_vocabulary_assistant: true });
    const accepted = await post("vocabulary-explanations", input, "session_id=fixture");
    assert.equal(accepted.status, 200);
    assert.equal(accepted.headers.get("cache-control"), "private, no-store");
    assert.deepEqual((await accepted.json()).data, explanation);
    assert.equal((await post("set-drafts", { prompt: "test", cefr_level: "A2", count: 10 }, "session_id=fixture")).status, 503);
  } finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
});

test("sanitized diagnostics distinguish repository, provider HTTP, transport, invalid output, timeout and internal errors without leaking secrets", async () => {
  const warnings = [];
  const secretMarker = "SYNTHETIC_SECRET_TOKEN_999";
  let mode = "repo";
  let currentUser = userId;
  const provider = createGeminiProvider({
    model: "gemini-3.5-flash-lite",
    apiKey: secretMarker,
    fetchImpl: async () => {
      if (mode === "http") return new Response(`{"error":"${secretMarker}"}`, { status: 502 });
      if (mode === "transport") throw new TypeError(`connect ECONNREFUSED ${secretMarker}`);
      if (mode === "invalid") return new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "not-json" }] } }] }), { status: 200 });
      return new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(explanation) }] } }] }), { status: 200 });
    },
  });
  const prisma = {
    cEFR_LEARNING_PASS: {}, cEFR_LEARNING_PASS_ITEM: {}, cEFR_LEARNING_PATH_STATE: {}, lEARNING_SESSION: {}, vOCABULARY_SET: {}, $queryRaw() { assert.fail("Unexpected SQL"); },
    aUTH_SESSION: { findUnique: async () => ({ expires_at: new Date(Date.now() + 60_000), user: { id: currentUser, role: "USER", is_active: true } }) },
  };
  const app = createApp({
    prisma,
    loginAbuseSecret: "fixture-only-".repeat(3),
    aiDevelopment: {
      env: { AI_VOCABULARY_ASSISTANT_ENABLED: "true" },
      provider: {
        generateStructured: (req) => mode === "timeout" ? Promise.reject(new AiError("AI_TIMEOUT", undefined, { reason: "provider_timeout" })) : provider.generateStructured(req),
      },
      repository: {
        findExplanationVocabulary: async () => {
          if (mode === "repo") throw new Error(`db pooler timeout ${secretMarker}`);
          if (mode === "internal") return { ...vocabulary, meanings: { map() { throw new Error(secretMarker); } } };
          return vocabulary;
        },
      },
    },
    diagnosticLogger: { warn: (entry) => warnings.push(entry), info() {} },
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const post = () => fetch(`${base}/api/ai/vocabulary-explanations`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-elvocab-ai": "1", cookie: "session_id=fixture" },
      body: JSON.stringify(input),
    });

    const cases = [
      ["repo", 503, "AI_PROVIDER_UNAVAILABLE", "repository_error", undefined],
      ["http", 503, "AI_PROVIDER_UNAVAILABLE", "provider_http_status", 502],
      ["transport", 503, "AI_PROVIDER_UNAVAILABLE", "provider_transport", undefined],
      ["invalid", 502, "AI_INVALID_PROVIDER_OUTPUT", "provider_invalid_output", undefined],
      ["timeout", 504, "AI_TIMEOUT", "provider_timeout", undefined],
      ["internal", 503, "AI_PROVIDER_UNAVAILABLE", "unexpected_internal", undefined],
    ];
    for (let index = 0; index < cases.length; index += 1) {
      const [nextMode, expectedStatus, expectedCode, expectedReason, expectedHttpStatus] = cases[index];
      mode = nextMode;
      currentUser = id(20 + index);
      const res = await post();
      const body = await res.json();
      assert.equal(res.status, expectedStatus);
      assert.equal(body.error.code, expectedCode);
      assert.equal("reason" in body.error, false);
      const last = warnings.at(-1);
      assert.equal(last.event, "ai_vocabulary_explanation_error");
      assert.equal(last.code, expectedCode);
      assert.equal(last.reason, expectedReason);
      assert.equal(last.httpStatus, expectedHttpStatus);
      assert.equal(typeof last.durationMs, "number");
    }
    assert.doesNotMatch(JSON.stringify(warnings), new RegExp(`${secretMarker}|interview|never send|10000000|generativelanguage`));
  } finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
});

test("repository diagnostic metadata captures allowlisted Prisma/PostgreSQL codes, phase timings and unknown fallback without leaking secrets", async () => {
  const warnings = [];
  const secretMarker = "SECRET_CONN_STRING_XYZ";
  let scenario = "p2024";
  const repo = createAiVocabularyRepository({
    $transaction: async (callback) => {
      if (scenario === "p2024") throw Object.assign(new Error(secretMarker), { code: "P2024" });
      const tx = {
        $executeRaw: async () => {
          if (scenario === "57014") throw Object.assign(new Error(secretMarker), { code: "P2010", meta: { code: "57014" } });
        },
        vOCABULARY_SET: {
          findFirst: async () => {
            if (scenario === "p2028") throw Object.assign(new Error(secretMarker), { code: "P2028" });
            return { id: set.set_id };
          },
        },
        vOCABULARY: {
          findFirst: async () => {
            if (scenario === "unknown") throw new Error(secretMarker);
            return vocabulary;
          },
        },
      };
      return callback(tx);
    },
  }, { authorizeSetActivity: async () => {} });

  let currentUser = userId;
  const prisma = {
    cEFR_LEARNING_PASS: {}, cEFR_LEARNING_PASS_ITEM: {}, cEFR_LEARNING_PATH_STATE: {}, lEARNING_SESSION: {}, vOCABULARY_SET: {}, $queryRaw() { assert.fail("Unexpected SQL"); },
    aUTH_SESSION: { findUnique: async () => ({ expires_at: new Date(Date.now() + 60_000), user: { id: currentUser, role: "USER", is_active: true } }) },
  };
  const app = createApp({
    prisma,
    loginAbuseSecret: "fixture-only-".repeat(3),
    aiDevelopment: { env: { AI_VOCABULARY_ASSISTANT_ENABLED: "true" }, provider: { generateStructured: () => explanation }, repository: repo },
    diagnosticLogger: { warn: (entry) => warnings.push(entry), info() {} },
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const cases = [
      ["p2024", "tx_acquire", "P2024"],
      ["57014", "tx_setup", "57014"],
      ["p2028", "authz_query", "P2028"],
      ["unknown", "vocab_query", "unknown"],
    ];
    for (let index = 0; index < cases.length; index += 1) {
      const [nextScenario, expectedPhase, expectedCode] = cases[index];
      scenario = nextScenario;
      currentUser = id(30 + index);
      const res = await fetch(`${base}/api/ai/vocabulary-explanations`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-elvocab-ai": "1", cookie: "session_id=fixture" },
        body: JSON.stringify(input),
      });
      const body = await res.json();
      assert.equal(res.status, 503);
      assert.equal(body.error.code, "AI_PROVIDER_UNAVAILABLE");
      assert.equal("repoPhase" in body.error, false);
      const last = warnings.at(-1);
      assert.equal(last.reason, "repository_error");
      assert.equal(last.repoPhase, expectedPhase);
      assert.equal(last.repoCode, expectedCode);
      assert.equal(typeof last.repoTotalMs, "number");
    }
    assert.doesNotMatch(JSON.stringify(warnings), new RegExp(secretMarker));
  } finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
});
