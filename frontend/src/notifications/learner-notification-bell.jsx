import { Bell, BookOpen, Flame, RotateCcw, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { learningSessionService } from "../services/learning-session-service.js";
import { NOTIFICATION_PAGE_SIZE } from "./learner-notification-cache.js";
import "./learner-notifications.css";

const relativeTime = new Intl.RelativeTimeFormat("vi", { numeric: "auto" });
const wholeNumber = new Intl.NumberFormat("vi");
const visual = {
  STREAK_INTERRUPTED: {
    Icon: Flame, color: "gray",
    title: ({ lost_streak_days } = {}) => Number.isSafeInteger(lost_streak_days) && lost_streak_days > 0
      ? `Bạn đã mất chuỗi ${wholeNumber.format(lost_streak_days)} ngày`
      : "Chuỗi học đã gián đoạn",
    message: () => "Đừng nản lòng! Hãy học một chút hôm nay để bắt đầu chuỗi mới nhé.",
  },
  STREAK_MILESTONE: {
    Icon: Flame, color: "gray", title: "Cột mốc chuỗi học",
    message: ({ days }) => `Bạn đã học ${days} ngày liên tiếp. Tuyệt vời, hãy giữ nhịp nhé!`,
  },
  VOCABULARY_MILESTONE: {
    Icon: BookOpen, color: "sky", title: "Cột mốc từ vựng",
    message: ({ started }) => `Bạn đã bắt đầu học ${wholeNumber.format(started)} từ vựng. Tiếp tục khám phá nhé!`,
  },
  REVIEW_DUE: {
    Icon: RotateCcw, color: "sky", title: "Nhắc nhở ôn tập",
    message: ({ due_count }) => `Bạn có ${wholeNumber.format(due_count)} từ vựng đến hạn ôn tập hôm nay.`,
  },
};

function formatRelativeTime(instant) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(instant)) / 60_000));
  if (minutes === 0) return "Vừa xong";
  if (minutes < 60) return relativeTime.format(-minutes, "minute");
  if (minutes < 1440) return relativeTime.format(-Math.floor(minutes / 60), "hour");
  return relativeTime.format(-Math.floor(minutes / 1440), "day");
}

export function LearnerNotificationBell({ cache, open, onToggle, onClose }) {
  const navigate = useNavigate();
  const state = useSyncExternalStore(cache.subscribe, cache.snapshot);
  const id = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const close = useRef(null);
  const list = useRef(null);
  const scrollTop = useRef(0);
  const listEnd = useRef(null);
  const reviewAction = useRef(null);
  const [streakActive, setStreakActive] = useState(false);
  const hasStreakMilestone = state.items.some(({ type }) => type === "STREAK_MILESTONE");

  useEffect(() => { void cache.refresh(); }, [cache]);
  useEffect(() => {
    if (open) {
      if (list.current) list.current.scrollTop = scrollTop.current;
      close.current?.focus();
    }
    return () => { reviewAction.current = null; };
  }, [open]);
  useEffect(() => {
    if (!open || !hasStreakMilestone) return;
    let current = true;
    learningSessionService.getCurrentStreak().then(
      ({ current_streak }) => { if (current) setStreakActive(current_streak > 0); },
      () => { if (current) setStreakActive(false); },
    );
    return () => { current = false; };
  }, [open, hasStreakMilestone]);

  useEffect(() => {
    if (!open || !state.cursor || state.loadingMore || state.refreshing || state.moreError) return;
    let listening = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (listening && entry?.isIntersecting && !cache.snapshot().moreError) void cache.loadMore();
    }, { root: list.current, rootMargin: "0px 0px 48px" });
    observer.observe(listEnd.current);
    return () => {
      listening = false;
      observer.disconnect();
    };
  }, [cache, open, state.cursor, state.loadingMore, state.refreshing, state.moreError]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event) {
      if (!root.current?.contains(event.target)) onClose();
    }
    function onKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  async function openReview(item) {
    if (reviewAction.current) return;
    const action = {};
    reviewAction.current = action;
    const read = item.read_at !== null || await cache.markOne(item.id);
    if (reviewAction.current !== action) return;
    reviewAction.current = null;
    if (read) {
      onClose();
      trigger.current?.focus();
      navigate("/review");
    } else if (!cache.snapshot().items.some(({ id }) => id === item.id)) {
      close.current?.focus();
    }
  }

  const countLabel = state.count === null ? "Thông báo, chưa có dữ liệu số mục chưa đọc" : `Thông báo, ${state.count} chưa đọc`;
  return (
    <div ref={root} className="learner-notification-anchor">
      <button type="button" ref={trigger} className="learner-notification-bell" aria-label={countLabel}
        aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => {
          if (!open) {
            setStreakActive(false);
            void cache.refresh();
          }
          onToggle();
        }}>
        <Bell size={21} aria-hidden="true" />
        {state.count > 0 && <span className="learner-notification-badge" aria-hidden="true">{state.count > 99 ? "99+" : state.count}</span>}
      </button>
      {open && (
        <section id={id} aria-labelledby={`${id}-title`} className="learner-notification-panel">
          <header className="learner-notification-panel-header">
            <div>
              <h2 id={`${id}-title`}>Thông báo</h2>
              <span className="learner-notification-meta">{state.count === null ? "Chưa rõ số mục chưa đọc" : `${state.count} chưa đọc`}</span>
            </div>
            <button type="button" className="learner-notification-action" disabled={state.count === null || state.count === 0 || state.readingAll}
              onClick={() => void cache.markAll()}>Đánh dấu tất cả đã đọc</button>
            <button ref={close} type="button" className="learner-notification-close" aria-label="Đóng thông báo" onClick={() => {
              onClose();
              trigger.current?.focus();
            }}><X size={19} aria-hidden="true" /></button>
          </header>
          <div ref={list} tabIndex={0} role="region" aria-label="Danh sách thông báo"
            className="learner-notification-list" onScroll={(event) => { scrollTop.current = event.currentTarget.scrollTop; }}>
            {!state.loaded && !state.refreshError && <div role="status" aria-label="Đang tải thông báo" className="learner-notification-skeleton">
              {Array.from({ length: NOTIFICATION_PAGE_SIZE }, (_, index) => <div key={index} />)}
            </div>}
            {!state.loaded && state.refreshError && <div className="learner-notification-empty">
              <p role="alert">Không thể tải thông báo.</p>
              <button type="button" className="learner-notification-action" onClick={() => void cache.refresh({ force: true })}>Thử lại</button>
            </div>}
            {state.loaded && state.items.length === 0 && <div className="learner-notification-empty">
              <Bell size={26} aria-hidden="true" />
              <strong>Chưa có thông báo.</strong>
              <p>Các thông báo mới sẽ xuất hiện tại đây.</p>
            </div>}
            {state.items.length > 0 && <ul>{state.items.map((item) => {
              const entry = visual[item.type];
              if (!entry) return null;
              const unread = item.read_at === null;
              const pending = state.reading.includes(item.id) || state.readingAll;
              const { Icon } = entry;
              const iconColor = item.type === "STREAK_MILESTONE" && streakActive ? "orange" : entry.color;
              const reminder = item.type === "REVIEW_DUE";
              const Row = reminder ? "div" : "button";
              const rowProps = reminder ? {} : {
                type: "button",
                "aria-disabled": !unread || pending,
                onClick: () => { if (unread && !pending) void cache.markOne(item.id); },
              };
              return <li key={item.id}>
                <Row className={`learner-notification-item${unread ? " is-unread" : ""}${reminder ? " has-review-action" : ""}`} {...rowProps}>
                  <span className={`learner-notification-icon is-${iconColor}`}><Icon size={20} aria-hidden="true" /></span>
                  <span className="learner-notification-copy">
                    <span className="learner-notification-title">{typeof entry.title === "function" ? entry.title(item.payload ?? {}) : entry.title}<span className="sr-only">, {unread ? "chưa đọc" : "đã đọc"}</span></span>
                    <span>{entry.message(item.payload)}</span>
                    <span className="learner-notification-item-meta">
                      <time dateTime={item.occurred_at}>{formatRelativeTime(item.occurred_at)}</time>
                      {reminder && <button type="button" className="learner-notification-action learner-notification-review-action"
                        aria-disabled={pending || state.refreshing}
                        onClick={() => { if (!pending && !state.refreshing) void openReview(item); }}>
                        Ôn tập ngay →
                      </button>}
                    </span>
                  </span>
                  {unread && <span className="learner-notification-dot" aria-hidden="true" />}
                </Row>
              </li>;
            })}</ul>}
            {state.cursor && <div ref={listEnd} className="learner-notification-list-end" aria-hidden="true" />}
          </div>
          {(state.loadingMore || (state.loaded && state.refreshError) || state.moreError || state.readError) && <footer className="learner-notification-panel-footer">
            {state.loaded && state.refreshError && <div><span role="status">Không thể làm mới.</span>{" "}
              <button type="button" className="learner-notification-action" onClick={() => void cache.refresh({ force: true })}>Thử lại</button></div>}
            {state.loadingMore && <span role="status">Đang tải thêm thông báo…</span>}
            {state.moreError && <div><span role="status">Không thể tải thêm thông báo.</span>{" "}
              <button type="button" className="learner-notification-action" disabled={state.refreshing} onClick={() => {
                list.current?.focus({ preventScroll: true });
                void cache.loadMore();
              }}>Thử tải thêm</button></div>}
            {state.readError && <span role="status">Không thể đánh dấu đã đọc. Vui lòng thử lại.</span>}
          </footer>}
        </section>
      )}
    </div>
  );
}
