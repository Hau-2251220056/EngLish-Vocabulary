import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuthentication } from "../auth/use-authentication.js";
import { aiService, setDraftErrorMessage } from "../services/ai-service.js";
import { createExplanationCache } from "./ai-explanation-cache.js";

// Keep the disclosed fields and scope together. Any scope change must revise this notice.
export const AI_EXPLANATION_DISCLOSURE = Object.freeze({
  scope: "gemini:word,pos,meaning-vi:v2",
  text: "Khi bạn yêu cầu giải thích, ELVocab chuyển từ tiếng Anh, từ loại và nghĩa tiếng Việt đến Google Gemini. Google có thể dùng nội dung gói miễn phí để cải thiện dịch vụ và người đánh giá có thể xem nội dung. Không gửi thông tin cá nhân hoặc nhạy cảm.",
});
const acknowledgements = new WeakMap();
// One current learning cache per login, including a remount of the same context.
const explanationCaches = new WeakMap();

function cancelPending(pending) {
  const controller = pending.current;
  pending.current = null;
  controller?.abort();
}

export function useAiExplanation({ enabled, accountId, sessionId, context, card, meaning, available, revealed = true }) {
  const { authenticationSession, refreshCurrentUser } = useAuthentication();
  const scope = enabled && accountId && sessionId && available ? JSON.stringify([accountId, context, sessionId]) : null;
  const cacheEntry = useMemo(() => {
    if (!scope || !authenticationSession) return null;
    const current = explanationCaches.get(authenticationSession);
    return current?.scope === scope ? current : { scope, authenticationSession, cache: createExplanationCache() };
  }, [scope, authenticationSession]);
  const cache = cacheEntry?.cache ?? null;
  const [opened, setOpened] = useState(null);
  const previousEntry = useRef(null);
  const pending = useRef(null);
  const key = cache && card?.id && meaning?.id && meaning.ai_explanation_eligible === true
    ? JSON.stringify([scope, card.id, meaning.id]) : null;
  const active = Boolean(revealed) && opened?.key === key && key !== null && opened.cache === cache;

  useLayoutEffect(() => {
    const previous = previousEntry.current;
    if (previous && previous !== cacheEntry && explanationCaches.get(previous.authenticationSession) === previous) {
      previous.cache.clear();
      explanationCaches.delete(previous.authenticationSession);
    }
    if (cacheEntry) {
      const current = explanationCaches.get(cacheEntry.authenticationSession);
      if (current !== cacheEntry) {
        current?.cache.clear();
        explanationCaches.set(cacheEntry.authenticationSession, cacheEntry);
      }
    }
    previousEntry.current = cacheEntry;
  }, [cacheEntry]);
  useLayoutEffect(() => () => cancelPending(pending), []);
  useLayoutEffect(() => {
    if (!active) cancelPending(pending);
  }, [active, cache, key]);

  async function request(dialog) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setOpened({ ...dialog, view: { state: "loading" } });
    try {
      const result = await aiService.explainVocabulary(dialog.input, controller.signal);
      if (pending.current !== controller) return;
      dialog.cache.set(dialog.key, result);
      setOpened({ ...dialog, view: { state: "ready", result } });
    } catch (error) {
      if (pending.current !== controller) return;
      if (error?.response?.status === 401) {
        acknowledgements.delete(authenticationSession);
        setOpened(null);
        void refreshCurrentUser();
        return;
      }
      setOpened({ ...dialog, view: { state: "error", message: setDraftErrorMessage(error) } });
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  function open(trigger) {
    const dialog = { key, cache, trigger, input: { vocabulary_id: card.id, meaning_id: meaning.id, context } };
    const result = cache.get(key);
    if (result) setOpened({ ...dialog, view: { state: "ready", result } });
    else if (acknowledgements.get(authenticationSession) === AI_EXPLANATION_DISCLOSURE) void request(dialog);
    else setOpened({ ...dialog, view: { state: "consent" } });
  }

  if (opened && !active) setOpened(null);
  return {
    open: key ? open : null,
    active,
    dialog: active ? {
      cacheKey: key, word: card.word, trigger: opened.trigger, view: opened.view,
      onRequest: () => {
        if (opened.view.state === "consent") acknowledgements.set(authenticationSession, AI_EXPLANATION_DISCLOSURE);
        void request(opened);
      },
      onClose: () => {
        cancelPending(pending);
        setOpened(null);
      },
    } : null,
  };
}
