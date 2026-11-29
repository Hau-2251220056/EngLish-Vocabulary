import { httpClient } from "./http-client.js";

const messages = {
  AI_DISABLED: "Tính năng AI hiện chưa khả dụng.",
  AI_INVALID_INPUT: "Kiểm tra lại yêu cầu học tập rồi thử lại.",
  AI_RATE_LIMITED: "Bạn đã gửi nhiều yêu cầu. Vui lòng đợi rồi thử lại.",
  AI_TIMEOUT: "Yêu cầu mất quá nhiều thời gian. Vui lòng thử lại.",
  AI_INVALID_PROVIDER_OUTPUT: "Chưa nhận được gợi ý hợp lệ. Vui lòng thử lại.",
  AI_CONTEXT_NOT_FOUND: "Từ vựng hoặc nghĩa này không còn khả dụng để giải thích.",
};

export function createAiService(client = httpClient) {
  return {
    async generateSetDraft(input, signal) {
      const { data } = await client.post("/api/ai/set-drafts", input, {
        headers: { "X-ELVocab-AI": "1" }, signal, timeout: 17_000,
      });
      const result = data?.success === true ? data.data : null;
      if (!validSetDraft(result, input)) throw new Error("AI_INVALID_PROVIDER_OUTPUT");
      return result;
    },
    async explainVocabulary(input, signal) {
      const { data } = await client.post("/api/ai/vocabulary-explanations", input, {
        headers: { "X-ELVocab-AI": "1" }, signal, timeout: 17_000,
      });
      const result = data?.success === true ? data.data : null;
      if (!validExplanation(result)) throw new Error("AI_INVALID_PROVIDER_OUTPUT");
      return result;
    },
  };
}

function exact(value, keys) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function text(max) {
  return (value) => typeof value === "string" && value.trim() === value && value.length > 0 && [...value].length <= max;
}

function list(value, max, valid) { return Array.isArray(value) && value.length <= max && value.every(valid); }

function validExplanation(value) {
  if (!exact(value, ["usage", "expansion", "memory"])) return false;
  const { usage, expansion, memory } = value;
  return exact(usage, ["contexts", "confusables", "common_errors"])
    && list(usage.contexts, 3, text(180)) && list(usage.common_errors, 3, text(180))
    && list(usage.confusables, 3, (entry) => exact(entry, ["word", "distinction"]) && text(60)(entry.word) && text(180)(entry.distinction))
    && exact(expansion, ["collocations", "examples"]) && list(expansion.collocations, 4, text(100))
    && list(expansion.examples, 3, (entry) => exact(entry, ["en", "vi"]) && text(180)(entry.en) && text(180)(entry.vi))
    && exact(memory, ["tip"]) && text(240)(memory.tip);
}

function validSetDraft(result, input) {
  if (result?.requested_count !== input.count || !Number.isInteger(result.returned_count)
    || result.returned_count < 0 || result.returned_count > input.count) return false;
  if (result.returned_count === 0) return result.status === "empty" && result.draft === null;
  const { draft } = result;
  return result.status === (result.returned_count === input.count ? "complete" : "partial")
    && typeof draft?.name === "string" && draft.name.trim() && draft.name.length <= 100
    && typeof draft.description === "string" && draft.description.length <= 500
    && draft.cefr_level === input.cefr_level && Array.isArray(draft.items)
    && draft.items.length === result.returned_count
    && new Set(draft.items.map((item) => item?.vocabulary_id)).size === draft.items.length
    && draft.items.every((item) => item?.cefr_level === input.cefr_level
      && [item.vocabulary_id, item.meaning_id, item.word, item.part_of_speech, item.meaning_vi]
        .every((value) => typeof value === "string" && value.trim()));
}

export function setDraftErrorMessage(error) {
  const code = error?.response?.data?.error?.code ?? error?.message;
  return Object.hasOwn(messages, code) ? messages[code] : "Chưa thể tạo gợi ý. Vui lòng thử lại.";
}

export const aiService = createAiService();
