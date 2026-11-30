import { httpClient } from "./http-client.js";
import { isRewardProjection, isXpLevelProjection } from "./xp-level-response.js";
import { leaderboardSession } from "../leaderboard/leaderboard-session.js";
import {
  requireCefrPassEvidenceSummary,
  requireSessionProjection,
  requireStreakProjection,
} from "./learning-session-service.js";

const LEARNING_ENDPOINT = "/api/learning";
const MODES = new Set(["SRS", "NORMAL"]);
const RATINGS = new Set(["AGAIN", "HARD", "GOOD", "EASY"]);
const SRS_INTERVALS = new Set([1, 3, 7, 14, 30]);
const PROGRESS_STATUSES = new Set(["LEARNING", "LEARNED", "NEEDS_REVIEW"]);
const STREAK_ACTIVITY_STATUSES = new Set(["ACTIVE", "INACTIVE", "UNAVAILABLE"]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class LearningApiError extends Error {
  constructor({ kind, code, message, status }) {
    super(message);
    this.name = "LearningApiError";
    this.kind = kind;
    this.code = code;
    this.status = status;
  }
}

export function createLearningService(client = httpClient) {
  return {
    async getLearningSet(setId, { mode = "SRS", omitMode = false } = {}) {
      if (!MODES.has(mode) || typeof omitMode !== "boolean") throw invalidModeError();
      try {
        const response = await client.get(
          `${LEARNING_ENDPOINT}/sets/${encodeURIComponent(setId)}`,
          omitMode ? undefined : { params: { mode } },
        );
        return requireLearningSet(response.data?.data, mode);
      } catch (error) {
        throw mapLearningError(error);
      }
    },

    async recordMeaningfulEvent(input) {
      if (!isRecord(input) || !RATINGS.has(input.rating)
        || (Object.hasOwn(input, "session_id") && !UUID_PATTERN.test(input.session_id))) {
        throw invalidRatingError();
      }
      const invalidate = leaderboardSession.captureInvalidation();
      try {
        const response = await client.post(`${LEARNING_ENDPOINT}/events`, input);
        const result = requireRatingProgress(response.data?.data, input);
        invalidate(result);
        return result;
      } catch (error) {
        throw mapLearningError(error);
      }
    },

    async getLearningProgress(query = {}) {
      try {
        const params = serializeProgressQuery(query);
        const response = await client.get(`${LEARNING_ENDPOINT}/progress`, { params });
        return requireLearningProgress(response.data?.data);
      } catch (error) {
        throw mapLearningError(error);
      }
    },

    async getGlobalReviewSummary() {
      try {
        const response = await client.get(`${LEARNING_ENDPOINT}/review`);
        return requireReviewSummary(response.data?.data);
      } catch (error) {
        throw mapLearningError(error);
      }
    },

    async getReviewCenterSummary() {
      try {
        const response = await client.get(`${LEARNING_ENDPOINT}/review/center`);
        return requireReviewCenterSummary(response.data?.data);
      } catch (error) {
        throw mapLearningError(error);
      }
    },

    async createGlobalReviewSession(operationId) {
      if (!UUID_PATTERN.test(operationId)) throw invalidRatingError();
      try {
        const response = await client.post(`${LEARNING_ENDPOINT}/review/sessions`, {
          operation_id: operationId,
        });
        return requireGlobalReviewSession(response.data?.data);
      } catch (error) {
        throw mapLearningError(error);
      }
    },
  };
}

function requireReviewSummary(value) {
  if (!isRecord(value) || !isNonNegativeInteger(value.due_count)
    || value.has_due_items !== (value.due_count > 0)
    || !isDateString(value.evaluated_at)
    || !(value.nearest_future_review_at === null || isDateString(value.nearest_future_review_at))) {
    throw invalidResponseError();
  }
  return value;
}

function requireReviewCenterSummary(value) {
  if (!isRecord(value) || !isNonNegativeInteger(value.due_count)
    || value.has_due_items !== (value.due_count > 0)
    || !(value.has_review_data === undefined || typeof value.has_review_data === "boolean")
    || !isDateString(value.evaluated_at)
    || !(value.nearest_future_review_at === null || isDateString(value.nearest_future_review_at))
    || !Array.isArray(value.sets) || !value.sets.every(isReviewCenterSet)) {
    throw invalidResponseError();
  }
  const setIds = value.sets.map(({ set_id: setId }) => setId);
  if (new Set(setIds).size !== setIds.length
    || (value.has_due_items && value.sets.length === 0)
    || (!value.has_due_items && value.sets.length !== 0)) {
    throw invalidResponseError();
  }
  return value;
}

function isReviewCenterSet(value) {
  return isRecord(value) && UUID_PATTERN.test(value.set_id)
    && typeof value.name === "string" && value.name.trim().length > 0
    && Number.isSafeInteger(value.due_count) && value.due_count > 0
    && ["PUBLIC", "PERSONAL"].includes(value.set_scope);
}

function requireGlobalReviewSession(value) {
  if (!isRecord(value) || typeof value.replayed !== "boolean"
    || !isDateString(value.evaluated_at) || !Array.isArray(value.cards)) {
    throw invalidResponseError();
  }
  if (value.session === null) {
    if (!["REVIEW_UP_TO_DATE", "REVIEW_FUTURE_DUE"].includes(value.reason)
      || value.cards.length !== 0
      || !(value.nearest_future_review_at === null || isDateString(value.nearest_future_review_at))) {
      throw invalidResponseError();
    }
    return value;
  }
  const session = requireSessionProjection(value.session);
  if (session.scope !== "GLOBAL" || session.mode !== "SRS"
    || value.cards.length !== session.snapshot_size
    || !value.cards.every((card) => isLearningCard(card) && isRatingPreviews(card.rating_previews))) {
    throw invalidResponseError();
  }
  const ids = value.cards.map(({ id }) => id);
  if (session.items.some(({ vocabulary_id: id }, index) => id !== ids[index])) {
    throw invalidResponseError();
  }
  return { ...value, session };
}

function requireLearningSet(value, requestedMode) {
  if (
    !isRecord(value) || value.mode !== requestedMode || typeof value.id !== "string"
    || typeof value.name !== "string" || !isNonNegativeInteger(value.total_items)
    || !Array.isArray(value.cards) || !value.cards.every(isLearningCard)
  ) throw invalidResponseError();

  if (requestedMode === "SRS") {
    if (
      !isDateString(value.evaluated_at)
      || !isNonNegativeInteger(value.eligible_count)
      || value.eligible_count !== value.cards.length
      || !(value.next_review_at === null || isDateString(value.next_review_at))
      || !value.cards.every((card) => isRatingPreviews(card.rating_previews))
    ) throw invalidResponseError();
  } else if (value.cards.length !== value.total_items) {
    throw invalidResponseError();
  }
  return value;
}

function isRatingPreviews(value) {
  if (!isRecord(value) || Object.keys(value).length !== RATINGS.size) return false;
  if (!isRecord(value.AGAIN)
    || value.AGAIN.kind !== "SESSION_REQUEUE"
    || value.AGAIN.interval_days !== null) return false;
  return ["HARD", "GOOD", "EASY"].every((rating) => (
    isRecord(value[rating])
    && value[rating].kind === "SCHEDULED"
    && SRS_INTERVALS.has(value[rating].interval_days)
  ));
}

function isLearningCard(value) {
  return isRecord(value) && typeof value.id === "string" && typeof value.word === "string"
    && isNonNegativeInteger(value.position) && Array.isArray(value.meanings)
    && isRecord(value.progress) && typeof value.progress.effective_status === "string"
    && isNonNegativeInteger(value.progress.stage)
    && (value.progress.interval_days === null || isNonNegativeInteger(value.progress.interval_days))
    && (value.progress.next_review_at === null || isDateString(value.progress.next_review_at))
    && isNonNegativeInteger(value.progress.review_count)
    && isNonNegativeInteger(value.progress.revision);
}

function requireRatingProgress(value, request) {
  if (
    !isRecord(value) || typeof value.vocabulary_id !== "string"
    || typeof value.status !== "string" || typeof value.effective_status !== "string"
    || !isNonNegativeInteger(value.stage)
    || !(value.interval_days === null || isNonNegativeInteger(value.interval_days))
    || !isDateString(value.next_review_at) || !isDateString(value.last_reviewed_at)
    || !isNonNegativeInteger(value.review_count) || !isNonNegativeInteger(value.revision)
    || !isRewardProjection(value.reward)
  ) throw invalidResponseError();
  if (request.session_id === undefined) {
    if (Object.hasOwn(value, "session") || Object.hasOwn(value, "streak")) {
      throw invalidResponseError();
    }
    return value;
  }
  if (typeof request.session_id !== "string") throw invalidRatingError();
  let session;
  try {
    session = requireSessionProjection(value.session);
  } catch {
    throw invalidResponseError();
  }
  const expectedEvidence = request.rating === "AGAIN" ? null : `SRS_${request.rating}`;
  const item = session.items.find(({ vocabulary_id: id }) => id === request.vocabulary_id);
  if (session.id !== request.session_id || session.set_id !== request.set_id
    || session.mode !== "SRS" || !item || item.evidence !== expectedEvidence) {
    throw invalidResponseError();
  }
  if (session.state === "COMPLETED") {
    try {
      requireStreakProjection(value.streak);
    } catch {
      throw invalidResponseError();
    }
  } else if (Object.hasOwn(value, "streak")) {
    throw invalidResponseError();
  }
  if (Object.hasOwn(value, "cefr_pass")) {
    try {
      requireCefrPassEvidenceSummary(value.cefr_pass);
    } catch {
      throw invalidResponseError();
    }
  }
  return value;
}

function serializeProgressQuery(query) {
  if (!isRecord(query)) throw invalidProgressQueryError();
  const supportedFields = new Set(["page", "page_size", "status", "scope"]);
  if (Object.keys(query).some((field) => !supportedFields.has(field))) {
    throw invalidProgressQueryError();
  }
  const params = {};
  for (const field of ["page", "page_size"]) {
    if (query[field] === undefined) continue;
    if (!Number.isSafeInteger(query[field]) || query[field] < 1) {
      throw invalidProgressQueryError();
    }
    params[field] = query[field];
  }
  if (query.page_size > 100) throw invalidProgressQueryError();
  if (query.status !== undefined) {
    if (!PROGRESS_STATUSES.has(query.status)) throw invalidProgressQueryError();
    params.status = query.status;
  }
  if (query.scope !== undefined) {
    if (query.scope !== "library") throw invalidProgressQueryError();
    params.scope = query.scope;
  }
  return params;
}

function requireLearningProgress(value) {
  if (
    !isRecord(value) || !isDateString(value.evaluated_at)
    || !isXpLevelProjection(value.xp_level)
    || !isSummary(value.summary)
    || !isStreakActivity7d(value.streak_activity_7d, value.evaluated_at)
    || !Array.isArray(value.items) || !value.items.every(isProgressItem)
    || !isPagination(value.pagination) || !isRecord(value.filter)
    || !(value.filter.status === null || PROGRESS_STATUSES.has(value.filter.status))
  ) throw invalidResponseError();
  return value;
}

function isStreakActivity7d(value, evaluatedAt) {
  if (!isRecord(value) || value.timezone !== "Asia/Ho_Chi_Minh"
    || !Array.isArray(value.days) || value.days.length !== 7) return false;
  const dates = value.days.map((day) => day?.date);
  if (!value.days.every((day) => isRecord(day) && isIsoDate(day.date)
    && STREAK_ACTIVITY_STATUSES.has(day.status))) return false;
  if (dates.some((date, index) => index > 0
    && Date.parse(`${date}T00:00:00.000Z`) - Date.parse(`${dates[index - 1]}T00:00:00.000Z`)
      !== 24 * 60 * 60 * 1000)) return false;
  return dates.at(-1) === toApplicationDate(evaluatedAt);
}

function toApplicationDate(value) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US-u-ca-gregory-nu-latn", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value)).filter(({ type }) => ["year", "month", "day"].includes(type))
    .map(({ type, value: part }) => [type, part]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isSummary(value) {
  if (!isRecord(value)) return false;
  const counts = [value.total_started, value.learning, value.learned, value.needs_review];
  return counts.every(isNonNegativeInteger)
    && value.total_started === value.learning + value.learned + value.needs_review;
}

function isProgressItem(value) {
  return isRecord(value) && isRecord(value.vocabulary)
    && typeof value.vocabulary.id === "string" && typeof value.vocabulary.word === "string"
    && (value.vocabulary.phonetic === null || typeof value.vocabulary.phonetic === "string")
    && PROGRESS_STATUSES.has(value.status) && isNonNegativeInteger(value.review_count)
    && (value.last_reviewed_at === null || isDateString(value.last_reviewed_at))
    && (value.interval_days === null || isNonNegativeInteger(value.interval_days))
    && (value.next_review_at === null || isDateString(value.next_review_at));
}

function isPagination(value) {
  return isRecord(value) && Number.isSafeInteger(value.page) && value.page > 0
    && Number.isSafeInteger(value.page_size) && value.page_size > 0 && value.page_size <= 100
    && isNonNegativeInteger(value.total_items) && isNonNegativeInteger(value.total_pages);
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isDateString(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function isNonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function mapLearningError(error) {
  if (error instanceof LearningApiError) return error;
  const status = error?.response?.status ?? null;
  const responseError = error?.response?.data?.error;
  const code = responseError?.code ?? "LEARNING_REQUEST_FAILED";
  return new LearningApiError({
    kind: status === 404 && code === "LEARNING_SET_NOT_FOUND"
      ? "not-found"
      : status === 409 ? "conflict" : status === null ? "operational" : "api",
    code,
    message: responseError?.message ?? (status === null
      ? "Learning service is unavailable." : "Learning request failed."),
    status,
  });
}

function invalidResponseError() {
  return new LearningApiError({ kind: "operational", code: "INVALID_LEARNING_RESPONSE", message: "Learning service returned an invalid response.", status: null });
}

function invalidProgressQueryError() {
  return new LearningApiError({ kind: "validation", code: "INVALID_LEARNING_PROGRESS_QUERY", message: "Learning progress query is invalid.", status: null });
}

function invalidModeError() {
  return new LearningApiError({ kind: "validation", code: "INVALID_LEARNING_MODE", message: "Learning mode is invalid.", status: null });
}

function invalidRatingError() {
  return new LearningApiError({ kind: "validation", code: "INVALID_LEARNING_RATING", message: "Learning rating is invalid.", status: null });
}

export const learningService = createLearningService();
