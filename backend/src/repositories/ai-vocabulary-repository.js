import { performance } from "node:perf_hooks";
import { projectSessionLifecycle } from "../services/learning-session-domain.js";

const ALLOWED_REPO_CODES = new Set(["P2024", "P2028", "P1001", "P1017", "57014", "55P03"]);

export function classifyRepoErrorCode(error) {
  const metaCode = error?.meta?.code;
  if (typeof metaCode === "string" && ALLOWED_REPO_CODES.has(metaCode)) return metaCode;
  const code = error?.code;
  if (typeof code === "string" && ALLOWED_REPO_CODES.has(code)) return code;
  return "unknown";
}

function ms(start, end) {
  return Math.max(0, Math.round(end - start));
}

export function createAiVocabularyRepository(prisma, { authorizeSetActivity, authorizeGlobalReview, now = () => new Date(), approvedMeaningIds } = {}) {
  const approved = approvedMeaningIds ? JSON.stringify(approvedMeaningIds) : null;
  return {
    findCandidates({ cefr, terms, phrases, expand, limit }) {
      return read(prisma, (tx) => tx.$queryRaw`
        WITH search_terms AS (
          SELECT value AS term, 4 AS weight FROM jsonb_array_elements_text(${JSON.stringify(terms)}::jsonb)
          UNION ALL
          SELECT value, 8 FROM jsonb_array_elements_text(${JSON.stringify(phrases)}::jsonb)
        ), ranked AS (
          SELECT v.id AS vocabulary_id, m.id AS meaning_id, v.word,
            m.part_of_speech, m.meaning_vi, m.cefr_level, v.owner_id,
            lower(regexp_replace(trim(normalize(v.word, NFC)), '[[:space:]]+', ' ', 'g')) AS headword,
            score.rank
          FROM "VOCABULARY_MEANING" m JOIN "VOCABULARY" v ON v.id = m.vocabulary_id
          CROSS JOIN LATERAL (
            SELECT ' ' || regexp_replace(lower(normalize(v.word, NFC)), '[^[:alnum:]]+', ' ', 'g') || ' ' AS word,
              ' ' || regexp_replace(lower(normalize(m.meaning_vi, NFC)), '[^[:alnum:]]+', ' ', 'g') || ' ' AS gloss
          ) AS words
          CROSS JOIN LATERAL (
            SELECT sum(CASE
              WHEN strpos(words.word, ' ' || term || ' ') > 0 THEN weight * 2
              WHEN strpos(words.gloss, ' ' || term || ' ') > 0 THEN weight
              WHEN ${expand} AND char_length(term) >= 3
                AND (strpos(words.word, term) > 0 OR strpos(words.gloss, term) > 0) THEN 1
              ELSE 0 END) AS rank
            FROM search_terms
          ) AS score
          WHERE v.owner_id IS NULL AND m.cefr_level = ${cefr} AND score.rank > 0
            AND (${approved}::jsonb IS NULL OR m.id IN (
              SELECT value::uuid FROM jsonb_array_elements_text(${approved}::jsonb)
            ))
        ), distinct_words AS (
          SELECT DISTINCT ON (headword) * FROM ranked
          ORDER BY headword, rank DESC, vocabulary_id, meaning_id
        )
        SELECT vocabulary_id, meaning_id, word, part_of_speech, meaning_vi, cefr_level, owner_id
        FROM distinct_words ORDER BY rank DESC, headword COLLATE "C", vocabulary_id, meaning_id LIMIT ${limit}
      `);
    },
    recheckCandidates(meaningIds, cefr) {
      return read(prisma, (tx) => tx.$queryRaw`
        SELECT v.id AS vocabulary_id, m.id AS meaning_id, v.word,
          m.part_of_speech, m.meaning_vi, m.cefr_level, v.owner_id
        FROM "VOCABULARY_MEANING" m JOIN "VOCABULARY" v ON v.id = m.vocabulary_id
        WHERE v.owner_id IS NULL AND m.cefr_level = ${cefr}
          AND m.id IN (SELECT value::uuid FROM jsonb_array_elements_text(${JSON.stringify(meaningIds)}::jsonb))
      `);
    },
    async findExplanationVocabulary({ userId, vocabularyId, context }) {
      const t0 = performance.now();
      let phase = "tx_acquire";
      let phaseStart = t0;
      const timings = {};
      try {
        return await prisma.$transaction(async (tx) => {
          const tAcquireEnd = performance.now();
          timings.txAcquireMs = ms(t0, tAcquireEnd);

          phase = "tx_setup";
          phaseStart = tAcquireEnd;
          await tx.$executeRaw`SET TRANSACTION READ ONLY`;
          await tx.$executeRaw`SET LOCAL statement_timeout = '2s'`;
          await tx.$executeRaw`SET LOCAL lock_timeout = '500ms'`;
          const tSetupEnd = performance.now();
          timings.txSetupMs = ms(tAcquireEnd, tSetupEnd);

          phase = "authz_query";
          phaseStart = tSetupEnd;
          if (context.kind === "set") {
            const set = await tx.vOCABULARY_SET.findFirst({ where: {
              id: context.set_id, OR: [{ is_public: true }, { is_public: false, owner_id: userId }],
              items: { some: { vocabulary_id: vocabularyId } },
            }, select: { id: true } });
            if (!set) { timings.authzMs = ms(tSetupEnd, performance.now()); phase = "tx_finalize"; phaseStart = performance.now(); return null; }
            try { await authorizeSetActivity(tx, userId, set.id, { readOnly: true }); }
            catch (error) {
              if (error?.code === "CEFR_LEVEL_LOCKED") { timings.authzMs = ms(tSetupEnd, performance.now()); phase = "tx_finalize"; phaseStart = performance.now(); return null; }
              throw error;
            }
          } else {
            const session = await tx.lEARNING_SESSION.findFirst({ where: {
              id: context.session_id, user_id: userId, scope: "GLOBAL", mode: "SRS",
              items: { some: { vocabulary_id: vocabularyId } },
            }, select: { status: true, expires_at: true } });
            if (!session || projectSessionLifecycle(session, now()) !== "ACTIVE"
              || !await authorizeGlobalReview(tx, userId, [{ vocabulary_id: vocabularyId }], { throwOnFailure: false })) {
              timings.authzMs = ms(tSetupEnd, performance.now()); phase = "tx_finalize"; phaseStart = performance.now();
              return null;
            }
          }
          const tAuthzEnd = performance.now();
          timings.authzMs = ms(tSetupEnd, tAuthzEnd);

          phase = "vocab_query";
          phaseStart = tAuthzEnd;
          const row = await tx.vOCABULARY.findFirst({ where: { id: vocabularyId, owner_id: null }, select: {
            id: true, owner_id: true, word: true,
            meanings: { orderBy: [{ created_at: "asc" }, { id: "asc" }], select: {
              id: true, part_of_speech: true, meaning_vi: true, cefr_level: true,
            } },
          } });
          const tVocabEnd = performance.now();
          timings.vocabMs = ms(tAuthzEnd, tVocabEnd);

          phase = "tx_finalize";
          phaseStart = tVocabEnd;
          return row;
        }, { maxWait: 3000, timeout: 7000, isolationLevel: "RepeatableRead" });
      } catch (error) {
        const failedAt = performance.now();
        const phaseKey = {
          tx_acquire: "txAcquireMs",
          tx_setup: "txSetupMs",
          authz_query: "authzMs",
          vocab_query: "vocabMs",
          tx_finalize: "txFinalizeMs",
        }[phase];
        if (phaseKey && timings[phaseKey] === undefined) timings[phaseKey] = ms(phaseStart, failedAt);
        timings.repoTotalMs = ms(t0, failedAt);
        const wrapped = new Error("REPOSITORY_READ_FAILED");
        wrapped.repoDiagnostic = { repoPhase: phase, repoCode: classifyRepoErrorCode(error), ...timings };
        throw wrapped;
      }
    },
    async findCanonicalIds(ids) {
      const rows = await read(prisma, (tx) => tx.vOCABULARY.findMany({ where: { id: { in: ids }, owner_id: null }, select: { id: true } }));
      return rows.map(({ id }) => id);
    },
  };
}

function read(prisma, query, options) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await tx.$executeRaw`SET LOCAL statement_timeout = '2s'`;
    await tx.$executeRaw`SET LOCAL lock_timeout = '500ms'`;
    return query(tx);
  }, { maxWait: 500, timeout: 2500, ...options });
}
