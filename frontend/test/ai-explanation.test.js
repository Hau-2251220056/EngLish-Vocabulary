import assert from "node:assert/strict";
import test from "node:test";
import { createExplanationCache } from "../src/learning/ai-explanation-cache.js";
import { createAiService } from "../src/services/ai-service.js";

test("explanation cache separates meaning identities and scope instances without a time limit", ({ mock }) => {
  mock.timers.enable({ apis: ["Date"], now: 10 });
  const first = createExplanationCache();
  const second = createExplanationCache();
  first.set("card:sense1", "first");
  first.set("card:sense2", "second");
  assert.equal(first.get("card:sense1"), "first");
  assert.equal(first.get("card:sense2"), "second");
  assert.equal(second.get("card:sense1"), null);
  mock.timers.tick(300_001);
  assert.equal(first.get("card:sense1"), "first");
  assert.equal(first.get("card:sense2"), "second");
  assert.equal(second.get("card:sense1"), null);
});

test("cache caps entries at 32 and clears results at scope teardown", () => {
  const cache = createExplanationCache();
  for (let i = 0; i < 33; i++) cache.set(i, i);
  assert.equal(cache.get(0), null);
  assert.equal(cache.get(1), 1);
  assert.equal(cache.get(32), 32);
  cache.set(1, "updated");
  cache.set(33, 33);
  assert.equal(cache.get(1), "updated");
  assert.equal(cache.get(2), null);
  cache.clear();
  assert.equal(cache.get(32), null);
});

test("client forwards context and AbortSignal and rejects a malformed successful response", async () => {
  const input = { vocabulary_id: "word", meaning_id: "sense", context: { kind: "set", set_id: "set" } };
  const signal = new AbortController().signal;
  const result = { usage: { contexts: [], confusables: [], common_errors: [] }, expansion: { collocations: [], examples: [] }, memory: { tip: "Mẹo" } };
  let response = result;
  const service = createAiService({ async post(url, body, options) {
    assert.equal(url, "/api/ai/vocabulary-explanations");
    assert.deepEqual(body, input);
    assert.deepEqual(options, { signal, timeout: 17_000, headers: { "X-ELVocab-AI": "1" } });
    return { data: { success: true, data: response } };
  } });
  assert.deepEqual(await service.explainVocabulary(input, signal), result);
  response = { ...result, memory: { tip: " ", unexpected: true } };
  await assert.rejects(service.explainVocabulary(input, signal), { message: "AI_INVALID_PROVIDER_OUTPUT" });
});
