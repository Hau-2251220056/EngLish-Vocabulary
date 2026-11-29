import { LoaderCircle, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { aiService, setDraftErrorMessage } from "../services/ai-service.js";
import { MODAL_BUTTON_CLASSES, PRIMARY_BUTTON_CLASSES } from "../components/button-styles.js";

const CLOSE = "grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl border-0 bg-transparent p-0 text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600";

export function AiSetGeneratorDialog({ onClose, onDraft }) {
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const requestRef = useRef(null);
  const [prompt, setPrompt] = useState("");
  const [cefr, setCefr] = useState("A2");
  const [count, setCount] = useState(15);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const length = [...prompt].length;

  useEffect(() => {
    const dialog = dialogRef.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    inputRef.current?.focus();
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
      dialog.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  function close() {
    requestRef.current?.abort();
    requestRef.current = null;
    onClose();
  }

  async function submit(event) {
    event.preventDefault();
    if (requestRef.current) return;
    if (!prompt.trim() || length > 300) {
      setFeedback({ kind: "validation", text: "Nhập yêu cầu học tập từ 1 đến 300 ký tự." });
      inputRef.current?.focus();
      return;
    }
    const request = new AbortController();
    requestRef.current = request;
    setPending(true);
    try {
      const result = await aiService.generateSetDraft({ prompt: prompt.trim(), cefr_level: cefr, count }, request.signal);
      if (requestRef.current !== request) return;
      if (result.status === "empty") setFeedback({ kind: "empty", text: "Chưa tìm được từ phù hợp. Hãy thử mô tả yêu cầu theo cách khác." });
      else onDraft(result);
    } catch (error) {
      if (requestRef.current === request) setFeedback({ kind: "error", text: setDraftErrorMessage(error) });
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
        setPending(false);
      }
    }
  }

  return <dialog ref={dialogRef} aria-labelledby="ai-set-title" className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[500px] overflow-y-auto rounded-2xl border-0 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/50" onCancel={(event) => { event.preventDefault(); close(); }}>
    <div className="grid gap-4 p-4 sm:p-5">
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <h2 id="ai-set-title" className="m-0 flex items-center gap-2 text-lg font-semibold"><Sparkles className="size-5 text-sky-700" aria-hidden="true" />Tạo bộ từ bằng AI</h2>
        <button type="button" className={CLOSE} aria-label="Đóng" onClick={close}><X className="size-5" aria-hidden="true" /></button>
      </header>
      <form className="grid gap-4" noValidate onSubmit={submit}>
        <div className="grid gap-1.5">
          <label htmlFor="ai-set-prompt" className="font-semibold">Yêu cầu học tập</label>
          <textarea id="ai-set-prompt" ref={inputRef} rows={3} maxLength={600} required placeholder="Ví dụ: Từ vựng giao tiếp khi đi du lịch..." value={prompt} disabled={pending} aria-invalid={feedback?.kind === "validation"} aria-describedby={`ai-set-count ai-set-disclosure${feedback?.kind === "validation" ? " ai-set-feedback" : ""}`} className="w-full rounded-xl border border-slate-300 px-3 py-2 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-sky-600" onChange={(event) => { setPrompt(event.target.value); setFeedback(null); }} />
          <p id="ai-set-count" className={`m-0 text-right text-xs ${length > 300 ? "text-red-700" : "text-slate-600"}`}>{length}/300</p>
          <p id="ai-set-disclosure" className="m-0 text-xs leading-relaxed text-slate-700">Khi dùng Gemini, ELVocab gửi yêu cầu học tập và thông tin từ vựng cần thiết đến Google. Google có thể dùng nội dung gói miễn phí để cải thiện dịch vụ và người đánh giá có thể xem nội dung. Không nhập thông tin cá nhân, nhạy cảm hoặc bí mật. Gợi ý AI có thể sai.</p>
        </div>
        <Options label="Trình độ CEFR" name="ai-set-cefr" options={["A1", "A2", "B1", "B2", "C1"]} value={cefr} onChange={setCefr} disabled={pending} />
        <Options label="Số lượng từ" name="ai-set-size" options={[10, 15, 20]} suffix=" từ" value={count} onChange={setCount} disabled={pending} />
        {feedback ? <p id="ai-set-feedback" role={pending ? undefined : feedback.kind === "empty" ? "status" : "alert"} className={`m-0 text-sm text-slate-800 ${pending ? "invisible" : ""}`}>{feedback.text}</p> : null}
        <span className="sr-only" role="status">{pending ? "Đang tạo gợi ý…" : ""}</span>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3 max-[700px]:flex-col-reverse max-[700px]:[&_button]:w-full">
          <button type="button" className={MODAL_BUTTON_CLASSES} onClick={close}>Hủy</button>
          <button type="submit" className={`${PRIMARY_BUTTON_CLASSES} min-w-36`} disabled={pending} aria-busy={pending}>
            {pending ? <><LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />Đang tạo...</> : feedback?.kind === "error" ? "Thử lại" : "Tạo gợi ý"}
          </button>
        </footer>
      </form>
    </div>
  </dialog>;
}

function Options({ label, name, options, suffix = "", value, onChange, disabled }) {
  return <fieldset className="m-0 min-w-0 border-0 p-0" disabled={disabled}>
    <legend className="mb-1.5 px-0 text-sm font-semibold">{label}</legend>
    <div className="flex flex-wrap gap-2">
      {options.map((option) => <label key={option} className="relative cursor-pointer has-disabled:cursor-not-allowed">
        <input type="radio" name={name} className="peer sr-only" checked={value === option} onChange={() => onChange(option)} />
        <span className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-700 peer-checked:border-sky-600 peer-checked:bg-sky-50 peer-checked:text-sky-900 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-600 peer-disabled:opacity-60">{option}{suffix}</span>
      </label>)}
    </div>
  </fieldset>;
}
