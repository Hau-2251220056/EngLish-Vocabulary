import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import express from "express";
import { createApp } from "../../src/create-app.js";
import { createAiController } from "../../src/controllers/ai-controller.js";
import { createAuthenticationMiddleware } from "../../src/middleware/authentication-middleware.js";
import { createRoleAuthorizationMiddleware } from "../../src/middleware/role-authorization-middleware.js";
import { createAiVocabularyRepository } from "../../src/repositories/ai-vocabulary-repository.js";
import { createAiRouter } from "../../src/routes/ai-routes.js";
import { createAiRateLimiter } from "../../src/services/ai-rate-limiter.js";
import { createAiService } from "../../src/services/ai-service.js";
import { AiError, createGeminiProvider, readAiSettings, resolveLocalGemini } from "../../src/services/gemini-provider.js";

const uuid = (value) => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const row = (index, word = `word${index}`, gloss = "nghĩa") => ({
  vocabulary_id: uuid(index), meaning_id: uuid(1000 + index), word, owner_id: null,
  part_of_speech: "noun", meaning_vi: gloss, cefr_level: "A2",
});
const input = { prompt: "từ vựng du lịch", cefr_level: "A2", count: 10 };
const response = (candidate_ids) => ({ name: "Bộ từ", description: "Mô tả", candidate_ids });

function harness({ rows = Array.from({ length: 10 }, (_, index) => row(index + 1)), provider, findCandidates, recheckCandidates, logger, permitsSense } = {}) {
  const calls = [];
  const limiter = createAiRateLimiter();
  const repository = {
    findCandidates: async (query) => { calls.push(["find", query]); return findCandidates ? findCandidates(query) : rows; },
    recheckCandidates: async (ids) => { calls.push(["recheck", ids]); return recheckCandidates ? recheckCandidates(ids) : rows.filter((item) => ids.includes(item.meaning_id)); },
  };
  const service = createAiService({ repository, limiter, logger, permitsSense, provider: { generateStructured: async (request) => {
    calls.push(["provider", request.data]);
    return provider ? provider(request) : response(request.data.candidates.map(({ id }) => id).slice(0, request.data.count));
  } } });
  return { service, calls, limiter, generate: (value = input, signal = new AbortController().signal) => service.generateSetDraft({ userId: "user", input: value, signal }) };
}

for (const [prompt, expected, word] of [
  ["Tôi muốn học từ vựng du lịch", ["du", "lịch"], "airport"],
  ["English job interview vocabulary", ["english", "job", "interview"], "interview"],
  ["Từ vựng lập trình", ["lập", "trình"], "program"],
  ["Vocabulary about emotions", ["emotions"], "emotions"],
]) {
  test(`bounded query input and hydration for ${prompt}`, async () => {
    const match = row(1, word, expected.join(" "));
    const { calls, generate } = harness({ rows: [match] });
    const result = await generate({ ...input, prompt });
    assert.deepEqual(calls.filter(([kind]) => kind === "find").map(([, query]) => [query.terms, query.expand, query.limit]), [[expected, false, 40], [expected, true, 60]]);
    assert.equal(result.status, "partial");
    assert.equal(result.draft.items[0].word, word);
    assert.equal(result.returned_count, 1);
  });
}

test("complete preserves provider order, hydrates once, and sends no internal IDs", async () => {
  const { calls, generate } = harness({ provider: ({ data }) => response(data.candidates.map(({ id }) => id).reverse()) });
  const result = await generate();
  assert.equal(result.status, "complete");
  assert.equal(result.draft.items[0].word, "word10");
  assert.deepEqual(calls.map(([name]) => name), ["find", "provider", "recheck"]);
  assert.doesNotMatch(JSON.stringify(calls[1][1]), /00000000|userId|owner_id|email|meaning_id/);
});

test("checks CEFR/canonical status, deduplicates senses and caps expanded catalog at 60", async () => {
  const rows = Array.from({ length: 84 }, (_, index) => row(index + 1));
  const illegal = [{ ...row(90), cefr_level: "C1" }, { ...row(91), owner_id: uuid(200) },
    { ...row(92, " WORD1 ") }, { ...rows[0], meaning_id: uuid(887) }];
  const { calls, generate } = harness({ rows, findCandidates: ({ expand }) => expand ? [...illegal.slice(0, 2), ...rows, ...illegal.slice(2)] : [rows[0], ...illegal] });
  assert.equal((await generate()).returned_count, 10);
  const offered = calls.find(([kind]) => kind === "provider")[1].candidates;
  assert.equal(offered.length, 60);
  assert.deepEqual(offered.slice(0, 3).map(({ word }) => word), ["word1", "word2", "word3"]);
  assert.equal(new Set(offered.map(({ word }) => word.trim().toLowerCase())).size, 60);
});

test("empty skips provider; valid provider abstention skips recheck", async () => {
  const none = harness({ rows: [] });
  assert.deepEqual(await none.generate(), { status: "empty", requested_count: 10, returned_count: 0, draft: null });
  assert.deepEqual(none.calls.map(([kind]) => kind), ["find", "find"]);
  const abstains = harness({ provider: () => response([]) });
  assert.equal((await abstains.generate()).status, "empty");
  assert.equal(abstains.calls.some(([kind]) => kind === "recheck"), false);
});

test("a changed or newly ineligible sense is removed during recheck", async () => {
  const { generate } = harness({ recheckCandidates: () => [{ ...row(1), owner_id: uuid(400) }, { ...row(2), meaning_vi: "changed" }, row(3)] });
  assert.deepEqual((await generate()).draft.items.map(({ word }) => word), ["word3"]);
});

for (const [label, result] of [["unknown ID", response([99])], ["duplicate ID", response([1, 1])], ["noninteger ID", response(["1"])], ["invalid metadata", { ...response([1]), name: "x".repeat(101) }], ["unexpected key", { ...response([1]), extra: true }]]) {
  test(`rejects provider ${label}`, async () => {
    const { generate } = harness({ provider: () => result });
    await assert.rejects(generate(), { code: "AI_INVALID_PROVIDER_OUTPUT" });
  });
}

test("strict request shape, count, CEFR and Unicode code-point limit", async () => {
  const { generate, calls } = harness({ rows: [] });
  for (const value of [{ ...input, count: "10" }, { ...input, cefr_level: "C2" }, { ...input, extra: true }, { ...input, prompt: " " }, { ...input, prompt: "😀".repeat(301) }]) {
    await assert.rejects(generate(value), { code: "AI_INVALID_INPUT" });
  }
  assert.equal(calls.length, 0);
  assert.equal((await generate({ ...input, prompt: "😀".repeat(300) })).status, "empty");
});

test("provider failure and cancellation release in-flight lock, without retry", async () => {
  const abort = new AbortController();
  let dispatched;
  const started = new Promise((resolve) => { dispatched = resolve; });
  let attempts = 0;
  const { generate } = harness({ provider: () => {
    attempts += 1;
    if (attempts === 1) { dispatched(); return new Promise(() => {}); }
    if (attempts === 2) throw new AiError("AI_TIMEOUT");
    return response([1]);
  } });
  const pending = generate(input, abort.signal);
  await started;
  await assert.rejects(generate(), { code: "AI_RATE_LIMITED" });
  abort.abort();
  await assert.rejects(pending, { name: "AbortError" });
  await assert.rejects(generate(), { code: "AI_TIMEOUT" });
  assert.equal((await generate()).returned_count, 1);
  assert.equal(attempts, 3);
});

test("rate limiter enforces 3/minute per USER, 12/minute per instance and bounded state", () => {
  let now = 0;
  const limiter = createAiRateLimiter(() => now);
  for (let i = 0; i < 3; i++) limiter.acquire("user")();
  assert.equal(limiter.acquire("user"), null);
  for (let i = 0; i < 12; i++) assert.equal(limiter.admitProviderCall(), true);
  assert.equal(limiter.admitProviderCall(), false);
  for (let i = 1; i < 1024; i++) limiter.acquire(String(i))();
  assert.equal(limiter.acquire("new"), null);
  now = 60_000;
  assert.equal(typeof limiter.acquire("new"), "function");
  assert.equal(limiter.admitProviderCall(), true);
});

test("repository uses only bounded read-only queries and SQL-owned canonical ranking", async () => {
  const statements = [];
  const fake = { async $transaction(callback, options) {
    assert.deepEqual(options, { maxWait: 500, timeout: 2500 });
    const capture = (sql, ...params) => { statements.push({ sql: sql.join("?"), params }); return []; };
    return callback({ $queryRaw: capture, $executeRaw: capture });
  } };
  const repo = createAiVocabularyRepository(fake);
  await repo.findCandidates({ cefr: "A2", terms: ["du", "lịch"], phrases: ["du lịch"], expand: false, limit: 40 });
  await repo.recheckCandidates([uuid(1001)], "A2");
  assert.deepEqual(statements.map(({ sql }) => sql.trim().split(/\s+/).slice(0, 2).join(" ")), ["SET TRANSACTION", "SET LOCAL", "SET LOCAL", "WITH search_terms", "SET TRANSACTION", "SET LOCAL", "SET LOCAL", "SELECT v.id"]);
  assert.match(statements[3].sql, /WHERE v\.owner_id IS NULL AND m\.cefr_level = \?/);
  assert.match(statements[3].sql, /DISTINCT ON \(headword\)[\s\S]*ORDER BY rank DESC[\s\S]*LIMIT \?/);
  assert.deepEqual(statements[3].params, ['["du","lịch"]', '["du lịch"]', false, "A2", null, null, 40]);
  const restricted = createAiVocabularyRepository(fake, { approvedMeaningIds: [uuid(1001)] });
  await restricted.findCandidates({ cefr: "A2", terms: ["du"], phrases: [], expand: false, limit: 40 });
  assert.match(statements.at(-1).sql, /m\.id IN/);
  assert.equal(statements.at(-1).params[4], JSON.stringify([uuid(1001)]));
});

test("settings fail closed and diagnostics omit raw configuration", () => {
  const entries = [];
  const settings = readAiSettings({ AI_SET_GENERATOR_ENABLED: "fake-secret", AI_VOCABULARY_ASSISTANT_ENABLED: "true", GEMINI_MODEL: "path/value" }, { warn: (entry) => entries.push(entry) });
  assert.deepEqual(settings, { setGenerator: false, vocabularyAssistant: true, model: null, apiKey: null });
  assert.doesNotMatch(JSON.stringify(entries), /fake-secret|path\/value/);
});

test("Gemini adapter uses injected fetch, bounds output and sanitizes provider errors", async () => {
  let status = 429;
  const provider = createGeminiProvider({ model: "test-model", apiKey: "fake-key", fetchImpl: async (url, options) => {
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent");
    assert.equal(options.headers["x-goog-api-key"], "fake-key");
    assert.equal(options.redirect, "error");
    assert.deepEqual(JSON.parse(options.body), {
      systemInstruction: { parts: [{ text: "test" }] },
      contents: [{ role: "user", parts: [{ text: "{}" }] }],
      generationConfig: { candidateCount: 1, responseMimeType: "application/json", responseJsonSchema: {}, maxOutputTokens: 768 },
    });
    if (status === 429) return new Response("private upstream message", { status, headers: { "retry-after": "30" } });
    if (status === 502) throw new Error("fake-key private upstream message");
    if (status === 401) return new Response("private upstream message", { status });
    if (status === 413) return new Response("x".repeat(32769));
    if (status === 206) return Response.json({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "{}" }] } }] });
    if (status === 204) return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "{" }] } }] });
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(response([1])) }] } }] });
  } });
  const request = { instruction: "test", data: {}, schema: {}, maxOutputTokens: 768, signal: new AbortController().signal };
  await assert.rejects(provider.generateStructured(request), { code: "AI_RATE_LIMITED", retryAfter: "30" });
  status = 502;
  await assert.rejects(provider.generateStructured(request), { message: "AI_PROVIDER_UNAVAILABLE" });
  status = 401;
  await assert.rejects(provider.generateStructured(request), { message: "AI_PROVIDER_UNAVAILABLE" });
  for (status of [413, 206, 204]) {
    await assert.rejects(provider.generateStructured(request), { code: "AI_INVALID_PROVIDER_OUTPUT" });
  }
  status = 200;
  assert.deepEqual(await provider.generateStructured(request), response([1]));
});

test("Gemini provider rejects oversized input and honors caller cancellation and its own timeout", async (t) => {
  let calls = 0;
  const provider = createGeminiProvider({ model: "gemini-3.5-flash-lite", apiKey: "fake-key", fetchImpl: async (_url, { signal }) => {
    calls++;
    signal.throwIfAborted();
    return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
  } });
  const controller = new AbortController();
  const request = { instruction: "test", data: {}, schema: {}, maxOutputTokens: 768, signal: controller.signal };
  await assert.rejects(provider.generateStructured({ ...request, data: { word: "x".repeat(6_000) } }), { code: "AI_INVALID_INPUT" });
  await assert.rejects(provider.generateStructured({ ...request, maxOutputTokens: 1025 }), { code: "AI_INVALID_INPUT" });
  assert.equal(calls, 0);
  const pending = provider.generateStructured(request);
  controller.abort(new Error("caller canceled"));
  await assert.rejects(pending, { message: "caller canceled" });
  await assert.rejects(provider.generateStructured(request), { message: "caller canceled" });
  assert.equal(calls, 1);
  t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort(new DOMException("expired", "TimeoutError")));
  await assert.rejects(provider.generateStructured({ ...request, signal: new AbortController().signal }), { code: "AI_TIMEOUT" });
  assert.equal(calls, 2);
});

test("explicit local Gemini requires an approved lexical manifest and filters changed or unauthorized candidates", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "elvocab-ai-manifest-"));
  const file = join(folder, "approved.json");
  t.after(() => { unlinkSync(file); rmdirSync(folder); });
  const approved = row(1, "airport", "sân bay");
  const { vocabulary_id, meaning_id, word, part_of_speech, meaning_vi, cefr_level } = approved;
  const sha256 = createHash("sha256").update(JSON.stringify([word, part_of_speech, meaning_vi, cefr_level])).digest("hex");
  writeFileSync(file, JSON.stringify({ version: 1, senses: [{ vocabulary_id, meaning_id, sha256 }] }));
  const env = { AI_PROVIDER: "gemini", NODE_ENV: "test", GEMINI_APPROVED_SENSES_FILE: file,
    GEMINI_API_KEY: "fake-key", GEMINI_MODEL: "gemini-3.5-flash-lite", AI_SET_GENERATOR_ENABLED: "true" };
  const resolve = (next) => resolveLocalGemini(next, readAiSettings(next));
  for (const override of [{ AI_PROVIDER: undefined }, { NODE_ENV: "production" }, { VERCEL: "1" },
    { GEMINI_APPROVED_SENSES_FILE: undefined }, { GEMINI_API_KEY: undefined }, { GEMINI_MODEL: "gemini-latest" },
    { AI_SET_GENERATOR_ENABLED: undefined }]) assert.equal(resolve({ ...env, ...override }), null);
  const { approvedSenses } = resolve(env);
  assert.deepEqual(approvedSenses.meaningIds, [meaning_id]);
  assert.equal(approvedSenses.permits(undefined, undefined, approved), false);
  assert.equal(approvedSenses.permits(vocabulary_id, meaning_id, { ...approved, cefr_level: "C1" }), false);
  const { calls, generate } = harness({ permitsSense: approvedSenses.permits, rows: [row(2), approved],
    recheckCandidates: async () => [{ ...approved, meaning_vi: "changed" }] });
  assert.equal((await generate()).status, "empty");
  assert.deepEqual(calls.find(([kind]) => kind === "provider")[1].candidates, [{ id: 1, word, pos: part_of_speech, gloss: meaning_vi }]);
  writeFileSync(file, JSON.stringify({ version: 1, senses: [{ vocabulary_id, meaning_id, sha256 }, { vocabulary_id, meaning_id, sha256 }] }));
  assert.equal(resolve(env), null);
});

async function withServer(app, run) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
}

test("HTTP capability gate, USER-only auth, origin/parser rules and safe 429", async () => {
  const app = express();
  const { service } = harness({ provider: () => { throw new AiError("AI_RATE_LIMITED", "19"); } });
  app.use((req, _res, next) => { req.cookies = { session_id: req.get("x-mock-session") }; next(); });
  app.use("/api/ai", createAiRouter({ controller: createAiController(service),
    authenticationMiddleware: createAuthenticationMiddleware({ authenticationService: { getCurrentUser: async (token) => ({ id: token, role: token }) } }),
    userAuthorizationMiddleware: createRoleAuthorizationMiddleware({ allowedRoles: ["USER"] }),
  }));
  await withServer(app, async (base) => {
    const post = (session, headers, body = JSON.stringify(input)) => fetch(`${base}/api/ai/set-drafts`, { method: "POST", body,
      headers: { "content-type": "application/json", "x-elvocab-ai": "1", ...(session && { "x-mock-session": session }), ...headers },
    });
    assert.equal((await post(null)).status, 401);
    assert.equal((await post("ADMIN")).status, 403);
    assert.equal((await post("USER", { "sec-fetch-site": "cross-site" })).status, 403);
    assert.equal((await post("USER", { "x-elvocab-ai": "" })).status, 403);
    assert.equal((await post("USER", { "content-type": "text/plain" })).status, 415);
    assert.equal((await post("USER", {}, "{")).status, 400);
    assert.equal((await post("USER", {}, JSON.stringify({ prompt: "x".repeat(4100) }))).status, 413);
    const limited = await post("USER");
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get("retry-after"), "19");
    assert.equal(limited.headers.get("cache-control"), "private, no-store");
    assert.equal((await limited.json()).error.code, "AI_RATE_LIMITED");
  });
});

test("real adapter is not activated by flags/key/model and mock generator can run independently", async () => {
  const prisma = {
    cEFR_LEARNING_PASS: {}, cEFR_LEARNING_PASS_ITEM: {}, cEFR_LEARNING_PATH_STATE: {}, lEARNING_SESSION: {}, vOCABULARY_SET: {},
    $queryRaw() { assert.fail("No real query should run"); },
    aUTH_SESSION: { findUnique: async () => ({ expires_at: new Date(Date.now() + 60_000), user: { id: uuid(1), role: "USER", is_active: true } }) },
  };
  const env = { AI_SET_GENERATOR_ENABLED: "true", AI_VOCABULARY_ASSISTANT_ENABLED: "true", GEMINI_MODEL: "test-model", GEMINI_API_KEY: "fake-key" };
  const app = createApp({ prisma, loginAbuseSecret: "fixture-only-".repeat(3), aiDevelopment: { env } });
  await withServer(app, async (base) => {
    const cookie = { cookie: "session_id=fixture" };
    const identity = await fetch(`${base}/api/auth/me`, { headers: cookie });
    assert.equal(identity.status, 200);
    assert.equal((await identity.json()).data.capabilities, undefined);
    assert.equal((await fetch(`${base}/api/ai/vocabulary-explanations`, { method: "POST" })).status, 401);
    assert.equal((await fetch(`${base}/api/ai/set-drafts`, { method: "POST" })).status, 401);
    const result = await fetch(`${base}/api/ai/set-drafts`, { method: "POST", headers: { ...cookie, "x-elvocab-ai": "1", "content-type": "application/json" }, body: JSON.stringify(input) });
    assert.equal(result.status, 503);
    assert.equal((await result.json()).error.code, "AI_DISABLED");
  });

  const testApp = createApp({ prisma, loginAbuseSecret: "fixture-only-".repeat(3), aiDevelopment: {
    env: { ...env, AI_VOCABULARY_ASSISTANT_ENABLED: "false" }, provider: { generateStructured() { assert.fail("Empty catalog must skip the provider"); } },
    repository: { findCandidates: async () => [] },
  } });
  await withServer(testApp, async (base) => {
    const headers = { cookie: "session_id=fixture", "x-elvocab-ai": "1", "content-type": "application/json" };
    const identity = await fetch(`${base}/api/auth/me`, { headers });
    assert.deepEqual((await identity.json()).data.capabilities, { ai_set_generator: true, ai_vocabulary_assistant: false });
    const result = await fetch(`${base}/api/ai/set-drafts`, { method: "POST", headers, body: JSON.stringify(input) });
    assert.equal(result.status, 200);
    assert.equal((await result.json()).data.status, "empty");
  });
});
