import { Sparkles, X } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { PRIMARY_BUTTON_CLASSES } from "../components/button-styles.js";
import { AI_EXPLANATION_DISCLOSURE } from "./use-ai-explanation.js";

const TABS = ["Cách dùng", "Mở rộng", "Ghi nhớ"];
const PANEL_GAP = 16;
const VIEWPORT_MARGIN = 16;
const MIN_PANEL_WIDTH = 320;
const MAX_PANEL_WIDTH = 400;
const MIN_PANEL_HEIGHT = 240;
const ACTION =
  "inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600";

function computePanelLayout(anchorElement) {
  const rect = anchorElement?.getBoundingClientRect?.();
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const availableRight = viewportWidth - rect.right - PANEL_GAP - VIEWPORT_MARGIN;
  if (availableRight < MIN_PANEL_WIDTH) return null;
  const minimumHeight = Math.min(MIN_PANEL_HEIGHT, Math.max(0, viewportHeight - VIEWPORT_MARGIN * 2));
  const latestTop = viewportHeight - VIEWPORT_MARGIN - minimumHeight;
  const width = Math.min(MAX_PANEL_WIDTH, Math.floor(availableRight));
  const left = Math.round(rect.right + PANEL_GAP);
  const top = Math.min(latestTop, Math.max(VIEWPORT_MARGIN, Math.round(rect.top)));
  const height = Math.min(Math.max(minimumHeight, Math.round(rect.height)), viewportHeight - top - VIEWPORT_MARGIN);
  return { top, left, width, height };
}

export function AiExplanationDialog({
  anchorRef,
  word,
  trigger,
  view,
  onRequest,
  onClose,
}) {
  const id = useId();
  const surfaceRef = useRef(null);
  const closeRef = useRef(null);
  const tabs = useRef([]);
  const explicitCloseRef = useRef(false);
  const initialFocusDoneRef = useRef(false);
  const measuredPanelRef = useRef(undefined);
  const focusTransferRef = useRef(null);
  const [tab, setTab] = useState(0);
  const [layout, setLayout] = useState({ ready: false, panel: null });
  const panelLayout = layout.panel;
  const isPanel = panelLayout !== null;

  function handleExplicitClose() {
    explicitCloseRef.current = true;
    onClose();
  }

  useLayoutEffect(() => {
    const anchor = anchorRef?.current;
    const scrollContainer = anchor?.closest(".learning-focus-shell");
    let scrollFrame = null;
    function updateLayout() {
      const panel = computePanelLayout(anchor);
      const previous = measuredPanelRef.current;
      if (previous === panel || (previous && panel && previous.top === panel.top &&
        previous.left === panel.left && previous.width === panel.width && previous.height === panel.height)) return;

      const surface = surfaceRef.current;
      if (surface && (surface.tagName === "ASIDE") !== Boolean(panel)) {
        // The old surface is still mounted here, so its focused control can be identified.
        const focused = document.activeElement;
        focusTransferRef.current = surface.contains(focused) ? focused.dataset.aiFocus ?? "close" : null;
      }
      measuredPanelRef.current = panel;
      setLayout({ ready: true, panel });
    }
    function handleScroll() {
      if (!measuredPanelRef.current || scrollFrame !== null) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = null;
        updateLayout();
      });
    }
    updateLayout();
    window.addEventListener("resize", updateLayout);
    scrollContainer?.addEventListener("scroll", handleScroll, { passive: true });
    const observer = typeof ResizeObserver === "function" && anchor ? new ResizeObserver(updateLayout) : null;
    if (observer && anchor) observer.observe(anchor);
    return () => {
      window.removeEventListener("resize", updateLayout);
      scrollContainer?.removeEventListener("scroll", handleScroll);
      if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
      observer?.disconnect();
    };
  }, [anchorRef]);

  useLayoutEffect(() => {
    if (!layout.ready) return undefined;
    const surface = surfaceRef.current;
    const overflow = document.body.style.overflow;
    if (!isPanel) {
      document.body.style.overflow = "hidden";
      surface.showModal();
    }

    const focusKey = focusTransferRef.current;
    focusTransferRef.current = null;
    if (focusKey || !initialFocusDoneRef.current) {
      const equivalent = focusKey && surface.querySelector(`[data-ai-focus="${focusKey}"]:not([hidden])`);
      (equivalent || closeRef.current)?.focus({ preventScroll: true });
    }
    initialFocusDoneRef.current = true;
    if (isPanel) return undefined;
    return () => {
      if (surface.open) surface.close();
      document.body.style.overflow = overflow;
    };
  }, [layout.ready, isPanel]);

  useLayoutEffect(() => () => {
    if (explicitCloseRef.current && trigger?.isConnected) trigger.focus({ preventScroll: true });
  }, [trigger]);

  useLayoutEffect(() => {
    if (!isPanel) return undefined;
    function handleEscape(event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      explicitCloseRef.current = surfaceRef.current?.contains(document.activeElement) ?? false;
      onClose();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isPanel, onClose]);

  function navigateTabs(event, index) {
    const next = {
      ArrowLeft: (index + 2) % 3,
      ArrowRight: (index + 1) % 3,
      Home: 0,
      End: 2,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setTab(next);
    tabs.current[next]?.focus();
  }

  const content = (
    <div
      className={panelLayout
        ? "flex h-full min-h-0 flex-col"
        : `flex max-h-[calc(100dvh-2rem)] flex-col ${view.state === "ready" ? "h-[clamp(12rem,60dvh,20rem)] sm:h-[clamp(12rem,66dvh,25rem)]" : ""}`}
    >
      <header className="flex shrink-0 items-start justify-between gap-2 border-b border-slate-200 px-4 py-2">
        <div className="min-w-0">
          <h2
            id={`${id}-title`}
            className="m-0 flex items-center gap-2 text-lg font-semibold"
          >
            <Sparkles className="size-5 text-sky-700" aria-hidden="true" />
            Giải thích AI
          </h2>
          <p className="m-0 line-clamp-2 [overflow-wrap:anywhere] text-sm text-slate-600">
            {word}
          </p>
        </div>
        <button
          ref={closeRef}
          data-ai-focus="close"
          type="button"
          className={`${ACTION} size-11 shrink-0 p-0`}
          aria-label="Đóng"
          onClick={handleExplicitClose}
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>
      {view.state !== "ready" ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {view.state === "consent" ? (
            <p className="m-0 text-sm leading-relaxed">
              {AI_EXPLANATION_DISCLOSURE.text}
            </p>
          ) : null}
          {view.state === "loading" ? (
            <p role="status" className="m-0 text-sm">
              Đang tải giải thích…
            </p>
          ) : null}
          {view.state === "error" ? (
            <p role="alert" className="m-0 text-sm text-red-800">
              {view.message}
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Nội dung giải thích"
            className="mx-4 flex shrink-0 items-center gap-2 border-b border-slate-200"
          >
            {TABS.map((label, index) => (
              <button
                type="button"
                key={label}
                ref={(element) => {
                  tabs.current[index] = element;
                }}
                role="tab"
                data-ai-focus={`tab-${index}`}
                id={`${id}-tab-${index}`}
                aria-controls={`${id}-panel-${index}`}
                aria-selected={tab === index}
                tabIndex={tab === index ? 0 : -1}
                onClick={() => setTab(index)}
                onKeyDown={(event) => navigateTabs(event, index)}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center border-0 border-b-2 border-transparent bg-transparent px-1.5 text-sm! font-semibold! text-slate-600 hover:text-sky-800 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600 aria-selected:border-sky-700 aria-selected:text-sky-800"
              >
                {label}
              </button>
            ))}
          </div>
          {TABS.map((label, index) => (
            <section
              key={label}
              role="tabpanel"
              data-ai-focus={`content-${index}`}
              id={`${id}-panel-${index}`}
              aria-labelledby={`${id}-tab-${index}`}
              hidden={tab !== index}
              tabIndex={tab === index ? 0 : -1}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 text-sm [overflow-wrap:anywhere] focus-visible:-outline-offset-2"
            >
              <ExplanationContent tab={index} result={view.result} />
            </section>
          ))}
        </>
      )}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-2">
        <p className="m-0 text-xs text-slate-600">
          Nội dung AI chỉ để tham khảo và có thể sai.
        </p>
        {view.state === "consent" || view.state === "error" ? (
          <button
            type="button"
            data-ai-focus="request"
            onClick={() => {
              closeRef.current?.focus();
              onRequest();
            }}
            className={
              view.state === "consent"
                ? PRIMARY_BUTTON_CLASSES
                : `${ACTION} bg-sky-700 text-white hover:bg-sky-800`
            }
          >
            {view.state === "error" ? "Thử lại" : "Xem giải thích"}
          </button>
        ) : null}
      </footer>
    </div>
  );

  if (!layout.ready) return null;

  if (panelLayout) {
    return (
      <aside
        ref={surfaceRef}
        data-ai-explanation-panel
        data-ai-explanation-surface
        aria-labelledby={`${id}-title`}
        style={{
          top: `${panelLayout.top}px`,
          left: `${panelLayout.left}px`,
          width: `${panelLayout.width}px`,
          height: `${panelLayout.height}px`,
        }}
        className="fixed z-30 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl"
      >
        {content}
      </aside>
    );
  }

  return (
    <dialog
      ref={surfaceRef}
      data-ai-explanation-dialog
      data-ai-explanation-surface
      aria-labelledby={`${id}-title`}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[540px] overflow-hidden rounded-2xl border-0 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
      onCancel={(event) => {
        event.preventDefault();
        handleExplicitClose();
      }}
    >
      {content}
    </dialog>
  );
}

function ExplanationContent({ result, tab }) {
  if (tab === 2) return <p className="m-0">{result.memory.tip}</p>;
  if (tab === 0)
    return (
      <>
        <DetailList title="Ngữ cảnh" items={result.usage.contexts} />
        <DetailList
          title="Từ dễ nhầm lẫn"
          items={result.usage.confusables.map(
            ({ word, distinction }) => `${word} — ${distinction}`,
          )}
        />
        <DetailList title="Lỗi phổ biến" items={result.usage.common_errors} />
      </>
    );
  return (
    <>
      <DetailList
        title="Cụm từ thường gặp"
        items={result.expansion.collocations}
      />
      <DetailList
        title="Ví dụ song ngữ"
        items={result.expansion.examples.map(({ en, vi }) => (
          <>
            <span lang="en">{en}</span>
            <br />
            {vi}
          </>
        ))}
      />
    </>
  );
}

function DetailList({ title, items }) {
  return (
    <div className="mb-3">
      <h3 className="m-0 font-semibold">{title}</h3>
      {items.length ? (
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-slate-600">Chưa có nội dung bổ sung.</p>
      )}
    </div>
  );
}
