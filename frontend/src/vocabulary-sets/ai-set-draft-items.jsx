import { Check, Plus, Search, X } from "lucide-react";
import { useRef, useState } from "react";
import { vocabularySetService } from "../services/vocabulary-set-service.js";

const ICON_ACTION =
  "grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:opacity-55";

export function AiSetDraftItems({ items, onChange, pending, notice }) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState({ status: "idle", items: [] });
  const request = useRef(0);
  const searchInput = useRef(null);

  function changeQuery(value) {
    request.current += 1;
    setQuery(value);
    setSearch({ status: "idle", items: [] });
  }

  async function searchWords() {
    if (!query.trim()) return;
    const current = ++request.current;
    setSearch({ status: "loading", items: [] });
    try {
      const matches = await vocabularySetService.searchVocabularyPicker(
        query.trim(),
      );
      if (request.current === current)
        setSearch({ status: "ready", items: matches });
    } catch {
      if (request.current === current)
        setSearch({ status: "error", items: [] });
    }
  }

  return (
    <section
      className="grid min-w-0 content-start gap-2"
      aria-labelledby="ai-draft-items-title"
    >
      <h3 id="ai-draft-items-title" className="m-0 font-semibold">
        Danh sách từ vựng theo thứ tự
      </h3>
      {notice ? (
        <p
          className="m-0 rounded-lg bg-sky-50 p-2 text-sm text-sky-900"
          role="status"
        >
          {notice}
        </p>
      ) : null}
      <ol className="m-0 max-h-44 list-decimal overflow-y-auto pl-6 text-sm">
        {items.map((item) => (
          <li key={item.vocabulary_id} className="border-b border-slate-100">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <span className="min-w-0 break-words">
                <strong>{item.word}</strong>
                {item.meaning_vi ? ` — ${item.meaning_vi}` : ""}
              </span>
              <button
                type="button"
                className={`${ICON_ACTION} text-slate-600 hover:not-disabled:bg-red-50 hover:not-disabled:text-red-700`}
                aria-label={`Gỡ ${item.word}`}
                disabled={pending}
                onClick={() =>
                  onChange(
                    items.filter(
                      ({ vocabulary_id }) =>
                        vocabulary_id !== item.vocabulary_id,
                    ),
                  )
                }
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ol>
      {!items.length ? (
        <p className="m-0 text-sm text-slate-600">
          Chưa có từ vựng trong bản nháp.
        </p>
      ) : null}
      <label htmlFor="ai-draft-picker" className="text-sm font-semibold">
        Tìm từ để thêm
      </label>
      <div className="relative">
        <input
          id="ai-draft-picker"
          placeholder="Nhập từ vựng cần tìm..."
          ref={searchInput}
          type="search"
          className="h-11 w-full min-w-0 appearance-none rounded-lg border border-slate-300 pr-[5.5rem] pl-2 focus-visible:outline-2 focus-visible:outline-sky-600 [&::-webkit-search-cancel-button]:appearance-none"
          value={query}
          disabled={pending}
          onChange={(event) => changeQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (search.status !== "loading") void searchWords();
            }
          }}
        />
        <div className="absolute inset-y-0 right-0 flex items-center">
          {query ? (
            <button
              type="button"
              className={`${ICON_ACTION} text-slate-600 hover:not-disabled:bg-slate-100`}
              aria-label="Xóa nội dung tìm kiếm"
              title="Xóa nội dung tìm kiếm"
              disabled={pending}
              onClick={() => {
                changeQuery("");
                searchInput.current?.focus();
              }}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            className={`${ICON_ACTION} text-sky-700 hover:not-disabled:bg-sky-50`}
            aria-label="Tìm từ"
            title="Tìm từ"
            disabled={pending || !query.trim() || search.status === "loading"}
            onClick={() => void searchWords()}
          >
            <Search className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      {search.status === "loading" ? (
        <p className="m-0 text-sm" role="status">
          Đang tìm từ…
        </p>
      ) : null}
      {search.status === "error" ? (
        <p className="m-0 text-sm text-red-700" role="alert">
          Không thể tìm từ. Hãy thử lại.
        </p>
      ) : null}
      {search.status === "ready" && !search.items.length ? (
        <p className="m-0 text-sm" role="status">
          Không tìm thấy từ phù hợp.
        </p>
      ) : null}
      {search.items.length ? (
        <ul
          className="m-0 grid max-h-40 gap-1 overflow-y-auto p-0"
          aria-label="Kết quả tìm từ"
        >
          {search.items.map((item) => {
            const alreadyAdded = items.some(
              (current) => current.vocabulary_id === item.id,
            );
            const ActionIcon = alreadyAdded ? Check : Plus;
            return (
              <li
                key={item.id}
                className="flex min-w-0 items-center justify-between gap-2 text-sm"
              >
                <span className="min-w-0 break-words">{item.word}</span>
                <button
                  type="button"
                  className={`${ICON_ACTION} text-sky-700 hover:not-disabled:bg-sky-50`}
                  aria-label={`${alreadyAdded ? "Đã thêm" : "Thêm"} ${item.word}`}
                  title={`${alreadyAdded ? "Đã thêm" : "Thêm"} ${item.word}`}
                  disabled={pending || alreadyAdded}
                  onClick={() =>
                    onChange([
                      ...items,
                      {
                        vocabulary_id: item.id,
                        word: item.word,
                        meaning_vi: item.primary_meaning?.meaning_vi,
                      },
                    ])
                  }
                >
                  <ActionIcon className="size-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
