import { projectNotificationEvents, streakQueryStart, VISIBILITY_MS } from "./learner-notification-domain.js";
import { toApplicationDate } from "./streak-domain.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export class LearnerNotificationError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function invalidQuery() {
  return new LearnerNotificationError(400, "NOTIFICATION_VALIDATION_ERROR", "Invalid notification request.");
}

function decodeCursor(cursor) {
  if (typeof cursor !== "string" || !/^[A-Za-z0-9_-]{1,120}$/.test(cursor)) throw invalidQuery();
  const [at, id, ...rest] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  const date = new Date(at);
  if (rest.length || !ISO_UTC.test(at) || !Number.isFinite(date.getTime()) || date.toISOString() !== at || !UUID.test(id ?? "")) throw invalidQuery();
  return { at: date, id };
}

function pageQuery(query, allowCursor) {
  if (Object.keys(query).some((key) => key !== "limit" && (!allowCursor || key !== "cursor"))) throw invalidQuery();
  const limit = query.limit ?? "3";
  if (typeof limit !== "string" || !/^([1-9]|[1-4][0-9]|50)$/.test(limit)) throw invalidQuery();
  return { limit: Number(limit), cursor: query.cursor === undefined ? null : decodeCursor(query.cursor) };
}

async function readPage(repo, userId, visibility, { cursor, limit }) {
  const { items, unread_count } = await repo.page(userId, visibility, cursor, limit + 1);
  const has_more = items.length > limit;
  const visible = items.slice(0, limit);
  const last = visible.at(-1);
  return {
    items: visible, unread_count, has_more,
    next_cursor: has_more ? Buffer.from(`${new Date(last.occurred_at).toISOString()}|${last.id}`).toString("base64url") : null,
  };
}

function activationDate(raw) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(raw)) return null;
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== raw.replace(/(?<!\.\d{3})Z$/, ".000Z")) return null;
  return date;
}

export function createLearnerNotificationService({ repository, readDueCount, now = () => new Date(), activatedAt }) {
  const activation = activationDate(activatedAt);
  const visibilityAt = (instant, reviewDue) => ({
    since: new Date(instant.getTime() - VISIBILITY_MS),
    day: toApplicationDate(instant),
    reviewDue,
  });

  return {
    list(userId, query, reviewDue = false) {
      return readPage(repository, userId, visibilityAt(now(), reviewDue), pageQuery(query, true));
    },

    async refresh(userId, query, reviewDue = false) {
      const options = pageQuery(query, false);
      const requestedAt = now();
      const requestedVisibility = visibilityAt(requestedAt, reviewDue);
      if (!activation || activation > requestedAt) return readPage(repository, userId, requestedVisibility, options);
      const eligibleSince = new Date(Math.max(requestedVisibility.since.getTime(), activation.getTime()));
      const source = await repository.sources(userId, streakQueryStart(eligibleSince), requestedVisibility.day, requestedAt);
      await repository.insert(userId, projectNotificationEvents({ ...source, now: requestedAt, eligibleSince }));
      if (!reviewDue) return readPage(repository, userId, requestedVisibility, options);
      const visibility = await repository.transact(async (repo, tx) => {
        await repo.lockRefresh(userId);
        const instant = now();
        const lockedVisibility = visibilityAt(instant, reviewDue);
        const dueCount = await readDueCount(tx, userId, instant);
        if (!Number.isSafeInteger(dueCount) || dueCount < 0) throw new Error("Invalid review due count.");
        await repo.reconcileReviewDue(userId, lockedVisibility.day, instant, dueCount);
        return lockedVisibility;
      });
      return readPage(repository, userId, visibility, options);
    },

    async markOne(userId, id, reviewDue = false) {
      if (!UUID.test(id)) throw invalidQuery();
      const instant = now();
      const visibility = visibilityAt(instant, reviewDue);
      const item = await repository.markOne(userId, id, visibility, instant);
      if (!item) throw new LearnerNotificationError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
      return { ...item, unread_count: await repository.unreadCount(userId, visibility) };
    },

    async markAll(userId, reviewDue = false) {
      const instant = now();
      const visibility = visibilityAt(instant, reviewDue);
      await repository.markAll(userId, visibility, instant);
      return { read_at: instant, unread_count: await repository.unreadCount(userId, visibility) };
    },
  };
}
