import { randomUUID } from "node:crypto";
import { Prisma } from "../generated/prisma/client.ts";

export function createLearnerNotificationRepository(prisma) {
  const inbox = prisma.lEARNER_NOTIFICATION;
  function visible(userId, { since, day, reviewDue }) {
    return Prisma.sql`
      "user_id" = ${userId}::uuid AND "occurred_at" >= ${since}::timestamptz
      AND ("type"::text <> 'REVIEW_DUE'
        OR (${reviewDue}::boolean AND "event_key" = ${day}
          AND NOT ("payload" @> '{"resolved":true}'::jsonb)))
    `;
  }

  return {
    async lockRefresh(userId) {
      await prisma.$queryRaw`
        SELECT pg_advisory_xact_lock(hashtextextended(${userId}::uuid::text || ':notification-refresh', 0))::text
      `;
    },

    async sources(userId, startDay, today, now) {
      const [source] = await prisma.$queryRaw`
        WITH RECURSIVE prior_run("day") AS (
          SELECT prior."activity_date" FROM "STREAK_DAY" prior
          WHERE prior."user_id" = ${userId}::uuid AND prior."activity_date" = ${startDay}::date - 1
            AND EXISTS (
              SELECT 1 FROM "STREAK_DAY" boundary
              WHERE boundary."user_id" = ${userId}::uuid AND boundary."activity_date" = ${startDay}::date
            )
          UNION ALL
          SELECT prior."activity_date" FROM prior_run run
          JOIN "STREAK_DAY" prior ON prior."user_id" = ${userId}::uuid
            AND prior."activity_date" = run."day" - 1
        )
        SELECT (SELECT COUNT(*)::int FROM prior_run) AS "priorRunLength", COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object('day', "activity_date"::text, 'qualified_at', "created_at" AT TIME ZONE 'UTC')
            ORDER BY "activity_date"
          ) FROM "STREAK_DAY"
          WHERE "user_id" = ${userId}::uuid
            AND "activity_date" BETWEEN ${startDay}::date AND ${today}::date
        ), '[]'::jsonb) AS days, ARRAY(
          SELECT "created_at" FROM (
            SELECT "created_at", row_number() OVER (ORDER BY "created_at", "id") AS n
            FROM (
              SELECT "created_at", "id" FROM "LEARNING_PROGRESS"
              WHERE "user_id" = ${userId}::uuid AND "created_at" <= ${now}::timestamp
              ORDER BY "created_at", "id"
              LIMIT 1000
            ) AS first_started
          ) AS progress
          WHERE n IN (25, 50, 100, 250, 500, 1000)
          ORDER BY n
        ) AS "progressDates"`;
      return source;
    },

    insert(userId, events) {
      if (!events.length) return;
      return inbox.createMany({ data: events.map((event) => ({ ...event, user_id: userId })), skipDuplicates: true });
    },

    reconcileReviewDue(userId, day, instant, count) {
      if (count === 0) {
        return prisma.$executeRaw`
          UPDATE "LEARNER_NOTIFICATION"
          SET "payload" = "payload" || '{"resolved":true}'::jsonb
          WHERE "user_id" = ${userId}::uuid AND "type" = 'REVIEW_DUE' AND "event_key" = ${day}
            AND NOT ("payload" @> '{"resolved":true}'::jsonb)
        `;
      }
      return prisma.$executeRaw`
        INSERT INTO "LEARNER_NOTIFICATION" ("id", "user_id", "type", "event_key", "payload", "occurred_at")
        VALUES (${randomUUID()}::uuid, ${userId}::uuid, 'REVIEW_DUE', ${day},
          ${JSON.stringify({ due_count: count })}::jsonb, ${instant}::timestamptz)
        ON CONFLICT ("user_id", "type", "event_key") DO UPDATE SET "payload" = EXCLUDED."payload"
        WHERE "LEARNER_NOTIFICATION"."payload" IS DISTINCT FROM EXCLUDED."payload"
      `;
    },

    async page(userId, visibility, cursor, limit) {
      const scope = visible(userId, visibility);
      const continuation = cursor
        ? Prisma.sql`AND ("occurred_at", "id") < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`
        : Prisma.empty;
      const [page] = await prisma.$queryRaw`
        SELECT (
          SELECT COUNT(*)::int FROM "LEARNER_NOTIFICATION"
          WHERE ${scope} AND "read_at" IS NULL
        ) AS unread_count, COALESCE((
          SELECT jsonb_agg(to_jsonb(page) ORDER BY page.occurred_at DESC, page.id DESC)
          FROM (
            SELECT "id", "type", "occurred_at", "read_at", "payload"
            FROM "LEARNER_NOTIFICATION"
            WHERE ${scope} ${continuation}
            ORDER BY "occurred_at" DESC, "id" DESC LIMIT ${limit}
          ) AS page
        ), '[]'::jsonb) AS items`;
      return page;
    },

    async markOne(userId, id, visibility, now) {
      const scope = Prisma.sql`${visible(userId, visibility)} AND "id" = ${id}::uuid`;
      await prisma.$executeRaw`
        UPDATE "LEARNER_NOTIFICATION" SET "read_at" = ${now}::timestamptz
        WHERE ${scope} AND "read_at" IS NULL
      `;
      const [item] = await prisma.$queryRaw`
        SELECT "id", "read_at" FROM "LEARNER_NOTIFICATION" WHERE ${scope}
      `;
      return item;
    },

    markAll(userId, visibility, now) {
      return prisma.$executeRaw`
        UPDATE "LEARNER_NOTIFICATION" SET "read_at" = ${now}::timestamptz
        WHERE ${visible(userId, visibility)} AND "read_at" IS NULL
      `;
    },

    async unreadCount(userId, visibility) {
      const [result] = await prisma.$queryRaw`
        SELECT COUNT(*)::int AS count FROM "LEARNER_NOTIFICATION"
        WHERE ${visible(userId, visibility)} AND "read_at" IS NULL
      `;
      return result.count;
    },

    transact(callback) {
      return prisma.$transaction((tx) => callback(createLearnerNotificationRepository(tx), tx), {
        isolationLevel: "ReadCommitted", maxWait: 2000, timeout: 5000,
      });
    },
  };
}
