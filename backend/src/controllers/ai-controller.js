import { AiError } from "../services/gemini-provider.js";

const ERRORS = {
  AI_INVALID_INPUT: [400, "Invalid AI request."],
  AI_REQUEST_TOO_LARGE: [413, "AI request is too large."],
  AI_UNSUPPORTED_MEDIA_TYPE: [415, "AI requests require JSON."],
  AI_ORIGIN_FORBIDDEN: [403, "AI request origin is not allowed."],
  AI_CONTEXT_NOT_FOUND: [404, "Vocabulary context is unavailable."],
  AI_RATE_LIMITED: [429, "Too many AI requests."],
  AI_INVALID_PROVIDER_OUTPUT: [502, "AI returned an invalid result."],
  AI_DISABLED: [503, "This AI feature is unavailable."],
  AI_PROVIDER_UNAVAILABLE: [503, "The AI service is temporarily unavailable."],
  AI_TIMEOUT: [504, "The AI request timed out."],
};

const DIAGNOSTIC_REASONS = new Set([
  "repository_error",
  "provider_http_status",
  "provider_transport",
  "provider_timeout",
  "client_aborted",
  "provider_invalid_output",
  "invalid_input",
  "context_not_found",
  "rate_limited",
  "feature_disabled",
  "unexpected_internal",
]);

const DEFAULT_REASONS = {
  AI_INVALID_INPUT: "invalid_input",
  AI_CONTEXT_NOT_FOUND: "context_not_found",
  AI_RATE_LIMITED: "rate_limited",
  AI_INVALID_PROVIDER_OUTPUT: "provider_invalid_output",
  AI_DISABLED: "feature_disabled",
  AI_TIMEOUT: "provider_timeout",
};

const REPO_PHASES = new Set(["tx_acquire", "tx_setup", "authz_query", "vocab_query", "tx_finalize", "unknown"]);
const REPO_CODES = new Set(["P2024", "P2028", "P1001", "P1017", "57014", "55P03", "unknown"]);
const REPO_TIMING_KEYS = ["txAcquireMs", "txSetupMs", "authzMs", "vocabMs", "txFinalizeMs", "repoTotalMs"];

function sanitizeDiagnostic(event, code, error, durationMs) {
  const diag = error instanceof AiError ? error.diagnostic : undefined;
  const rawReason = diag?.reason;
  const reason = DIAGNOSTIC_REASONS.has(rawReason) ? rawReason : (DEFAULT_REASONS[code] ?? "unexpected_internal");
  const entry = { event, code, reason, durationMs: Math.max(0, durationMs) };
  const status = diag?.httpStatus;
  if (Number.isInteger(status) && status >= 100 && status <= 599) entry.httpStatus = status;
  if (reason === "repository_error" && diag) {
    if (REPO_PHASES.has(diag.repoPhase)) entry.repoPhase = diag.repoPhase;
    if (REPO_CODES.has(diag.repoCode)) entry.repoCode = diag.repoCode;
    for (const key of REPO_TIMING_KEYS) {
      if (Number.isInteger(diag[key]) && diag[key] >= 0) entry[key] = diag[key];
    }
  }
  return entry;
}

export function sendAiError(res, code, retryAfter) {
  const [status, message] = ERRORS[code];
  if (code === "AI_RATE_LIMITED" && /^[1-9]\d{0,3}$/.test(retryAfter ?? "")) res.set("Retry-After", retryAfter);
  return res.status(status).json({ success: false, error: { code, message } });
}

export function createAiController(service, logger) {
  function handle(action, event) {
    return async (req, res) => {
      const startedAt = Date.now();
      const disconnect = new AbortController();
      const signal = AbortSignal.any([disconnect.signal, AbortSignal.timeout(14_000)]);
      const onClose = () => disconnect.abort();
      const onTimeout = () => {
        if (!disconnect.signal.aborted && !res.headersSent) {
          logger?.warn?.(sanitizeDiagnostic(event, "AI_TIMEOUT", null, Date.now() - startedAt));
          sendAiError(res, "AI_TIMEOUT");
        }
      };
      res.once("close", onClose);
      signal.addEventListener("abort", onTimeout, { once: true });
      try {
        const data = await action({ userId: req.user.id, input: req.body, signal });
        if (!signal.aborted) res.json({ success: true, data });
      } catch (error) {
        if (disconnect.signal.aborted || res.headersSent) return;
        const code = signal.aborted ? "AI_TIMEOUT" : error instanceof AiError && Object.hasOwn(ERRORS, error.code)
          ? error.code : "AI_PROVIDER_UNAVAILABLE";
        logger?.warn?.(sanitizeDiagnostic(event, code, error, Date.now() - startedAt));
        sendAiError(res, code, error instanceof AiError ? error.retryAfter : undefined);
      } finally {
        res.off("close", onClose);
        signal.removeEventListener("abort", onTimeout);
      }
    };
  }
  return {
    setDraft: handle(service.generateSetDraft, "ai_set_draft_error"),
    explainVocabulary: handle(service.explainVocabulary, "ai_vocabulary_explanation_error"),
  };
}
