import { readApprovedAiSenses } from "./ai-approved-senses.js";

const LOCAL_GEMINI_MODELS = new Set(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);

export class AiError extends Error {
  constructor(code, retryAfter, diagnostic = null) {
    super(code);
    this.code = code;
    this.retryAfter = retryAfter;
    this.diagnostic = diagnostic;
  }
}

export function readAiSettings(env, logger) {
  function flag(name) {
    if (env[name] !== undefined && env[name] !== "true" && env[name] !== "false") {
      logger?.warn?.({ event: "ai_invalid_flag", setting: name });
    }
    return env[name] === "true";
  }

  return {
    setGenerator: flag("AI_SET_GENERATOR_ENABLED"),
    vocabularyAssistant: flag("AI_VOCABULARY_ASSISTANT_ENABLED"),
    model: /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(env.GEMINI_MODEL ?? "") ? env.GEMINI_MODEL : null,
    apiKey: typeof env.GEMINI_API_KEY === "string" && /^\S+$/.test(env.GEMINI_API_KEY) ? env.GEMINI_API_KEY : null,
  };
}

export function resolveLocalGemini(env, settings, logger) {
  if (env.AI_PROVIDER !== "gemini" || env.NODE_ENV !== "test" || env.VERCEL
    || (!settings.setGenerator && !settings.vocabularyAssistant)) return null;
  const approvedSenses = readApprovedAiSenses(env.GEMINI_APPROVED_SENSES_FILE);
  if (!LOCAL_GEMINI_MODELS.has(settings.model) || !settings.apiKey || !approvedSenses) {
    logger?.warn?.({ event: "ai_gemini_configuration_unavailable" });
    return null;
  }
  return { approvedSenses, provider: createGeminiProvider(settings) };
}

export function createGeminiProvider({ model, apiKey, fetchImpl = globalThis.fetch }) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(model ?? "") || typeof apiKey !== "string" || !/^\S+$/.test(apiKey)) {
    throw new AiError("AI_DISABLED");
  }

  return {
    async generateStructured({ instruction, data, schema, maxOutputTokens, signal }) {
      signal.throwIfAborted();
      const dataJson = JSON.stringify(data);
      if (typeof instruction !== "string" || typeof dataJson !== "string" || !schema
        || Buffer.byteLength(instruction + JSON.stringify(schema) + dataJson) > 6_000
        || !Number.isInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 1024) {
        throw new AiError("AI_INVALID_INPUT");
      }
      const providerSignal = AbortSignal.any([signal, AbortSignal.timeout(10_000)]);
      try {
        const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: "POST",
          redirect: "error",
          signal: providerSignal,
          headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: instruction }] },
            contents: [{ role: "user", parts: [{ text: dataJson }] }],
            generationConfig: { candidateCount: 1, responseMimeType: "application/json", responseJsonSchema: schema, maxOutputTokens },
          }),
        });
        if (!response.ok) {
          const retryAfter = response.headers.get("retry-after");
          const httpStatus = Number.isInteger(response.status) ? response.status : undefined;
          await response.body?.cancel().catch(() => {});
          if (response.status === 429) {
            throw new AiError("AI_RATE_LIMITED", /^[1-9]\d{0,3}$/.test(retryAfter ?? "") ? retryAfter : undefined, { reason: "provider_http_status", httpStatus });
          }
          throw new AiError("AI_PROVIDER_UNAVAILABLE", undefined, { reason: "provider_http_status", httpStatus });
        }
        const payload = await readBoundedJson(response);
        const candidates = payload?.candidates;
        const result = Array.isArray(candidates) && candidates.length === 1 ? candidates[0] : null;
        const parts = result?.content?.parts;
        if (result?.finishReason !== "STOP" || !Array.isArray(parts)) throw new AiError("AI_INVALID_PROVIDER_OUTPUT", undefined, { reason: "provider_invalid_output" });
        const answer = parts.filter((part) => part?.thought !== true);
        if (!answer.length || answer.some((part) => typeof part?.text !== "string")) throw new AiError("AI_INVALID_PROVIDER_OUTPUT", undefined, { reason: "provider_invalid_output" });
        const text = answer.map(({ text: part }) => part).join("");
        try { return JSON.parse(text); } catch { throw new AiError("AI_INVALID_PROVIDER_OUTPUT", undefined, { reason: "provider_invalid_output" }); }
      } catch (error) {
        if (signal.aborted) throw signal.reason;
        if (providerSignal.aborted) throw new AiError("AI_TIMEOUT", undefined, { reason: "provider_timeout" });
        if (error instanceof AiError) throw error;
        throw new AiError("AI_PROVIDER_UNAVAILABLE", undefined, { reason: "provider_transport" });
      }
    },
  };
}

async function readBoundedJson(response) {
  if (!response.body) throw new AiError("AI_INVALID_PROVIDER_OUTPUT");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      size += value.byteLength;
      if (size > 32 * 1024) throw new AiError("AI_INVALID_PROVIDER_OUTPUT");
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    await reader.cancel().catch(() => {});
    throw new AiError("AI_INVALID_PROVIDER_OUTPUT");
  } finally {
    reader.releaseLock();
  }
}
