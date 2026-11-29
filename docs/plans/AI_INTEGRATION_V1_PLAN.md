# AI Integration V1 — Technical design and implementation plan

## Current delivery status

Under **HD-79**, Vocabulary Assistant is the sole V1 release target. The Set
Generator implementation is preserved with its release **DEFERRED**. The
features have independent flags that default off. The real Gemini adapter was
implemented and verified in controlled local TEST with the approved HD-78
manifest. Production activation remains **BLOCKED** and both Production flags
stay off.

HUMAN Visual Acceptance is **ACCEPTED**. Checkpoint 346 is **PASS WITH LIMITATIONS**
and checkpoint 347 is **PASS** with no **MUST FIX** findings. HUMAN Final
Acceptance is **ACCEPTED**, including the recorded verification limits and
residual risks. AI Integration V1 remains **IN_PROGRESS** pending Git
integration.
See [current status and verification limitations](../FEATURE_STATUS.md#ai-integration-v1-current-status).

The design and checkpoint records below describe the state at each milestone.
HD-79 supersedes the release scope originally recorded in HD-74, and the
Assistant presentation follows the [accepted UI specification](../UI_UX_SPEC.md#ai-vocabulary-assistant).

## Historical design baseline

**Prompt 339 design baseline · 2026-11-27.** At that checkpoint, implementation
required separate HUMAN approval. The Graduation Release and global Feature
Freeze remained in effect. The non-AI baseline was dev
`c38111daee784ed9b47a67b980908db5b526c6cc` and Production main
`570f5dc0662527d29c12a3220ef97579740b93d6`. Prompt 338 verified CI #111
and Guarded TEST #157 on the exact dev commit.

## Decisions and scope

- **HD-74.** AI V1 contains only AI Set Generator and AI Vocabulary Assistant. Deliver the generator first, independently switchable. Keep zero new tables, Prisma schema changes or migrations. Preserve vocabulary ownership, learning flows and XP, SRS, Streak, Quiz and CEFR behavior. Use no Storage, AI cover or image services, chatbot, AI speaking or Quiz, embeddings, RAG, vector database, Redis, history or persistent usage counters.
- **HD-75.** Use Gemini API Free Tier, with a zero-cost target and a backend-configurable model. HUMAN reports Google AI Studio shows Gemini 3.5 Flash Lite as preferred and Gemini 3.1 Flash Lite as alternative, each at 15 RPM, 250K TPM and 500 RPD. Exact model IDs, project/API availability, effective quotas and output quality remain unverified. The alternative is a manual selection. No automatic retry, model fallback or billing activation.
- **HD-76.** Work is scoped to the AI feature branch. Mock the provider for development and automated tests, with local/TEST first. Real Gemini calls require separate authorization. Public Production activation requires separate HUMAN approval after provider terms, privacy, licensing and runtime verification. The Graduation Release and global Feature Freeze remain intact.

## Shared Express service

Mount two explicit routes under `/api/ai` using the existing authentication and USER authorization middleware. Validate JSON on each route and require `X-ELVocab-AI: 1` for browser POSTs. Follow the same-origin mutation pattern in `backend/src/routes/learner-notification-routes.js`, rejecting incompatible Fetch Metadata when present and retaining existing CORS behavior. Reuse the existing `/api` proxy and HTTP client. Every AI response, including errors, uses `Cache-Control: private, no-store`. Provider failures are request-local.

The controller maps HTTP, the AI service prepares and verifies the feature output, repositories resolve trusted vocabulary and context, and a narrow injected provider implements `generateStructured` with native Node `fetch`. Tests inject an in-process fake. The real adapter uses a fixed Gemini API host and operation, sends the key via header, disables redirects, and takes the model only from validated backend config. Bound HTTP parsing on the AI routes before the shared JSON parser (at most 4 KiB request JSON), the provider response to 32 KiB, and generated output to 768 tokens for drafts or 1,024 for explanations. Use provider structured JSON and independently validate returned types, keys, string lengths and arrays. Treat user text and lexical data as data, exclude tools and external URLs, and render the result as React text. Log only safe metadata such as feature, duration, outcome and counts. Exclude raw request/response bodies, upstream exception text, credential values and URLs carrying secrets from diagnostics.

| Backend setting | Default and behavior |
| --- | --- |
| `AI_SET_GENERATOR_ENABLED`, `AI_VOCABULARY_ASSISTANT_ENABLED` | Both `false`. Accept only explicit `true` or `false`. Invalid values disable the affected feature and emit a metadata-only diagnostic. |
| `AI_PROVIDER` | Unset. Explicit `gemini` selection is accepted only in local TEST mode and outside Vercel. Mock tests inject their provider directly. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Unset. Use an ignored backend environment file. The key and a manually selected, approved model ID are required. Gemini 3.5 Flash-Lite is the selected model. Gemini 3.1 Flash-Lite can be chosen deliberately after a separate availability check. |
| `GEMINI_APPROVED_SENSES_FILE` | Unset. Path to an externally reviewed, nonempty manifest. Missing or invalid config disables real AI without disrupting startup. |

Pass two additive capability booleans through the existing authenticated `/api/auth/me` response for UI visibility. Treat an absent capability as `false`. Compute them server-side from feature readiness and any approved rollout audience. Preserve existing auth/parsing behavior and enforce capability and authorization again at each AI POST. For the assistant, an additive eligibility boolean on the displayed meaning data allows Flashcard to omit the AI action for uncleared or user-created senses. Missing eligibility means unavailable. Cache capability/eligibility only with the existing session-scoped state and recheck access on cache misses and every backend request.

Initial timeout budget is up to 10 seconds for Gemini, 14 seconds for the route and 17 seconds for the client. Propagate abort on disconnect where the runtime exposes it. Stop waiting and ignore canceled results even if the provider or proxy continues processing. The fixed budget must include candidate lookup and validation. Confirm effective Function/proxy limits and handler behavior before real activation.

Initial per-instance limits across both routes are **3 admitted requests per USER per rolling minute**, **one in-flight per USER**, and **12 provider admissions per instance per rolling minute**. Charge provider admissions even when canceled or failed after dispatch. Expire entries after the window and cap the map at 1,024 users, rejecting new admissions when capacity is exhausted. These settings leave local headroom below the HUMAN-reported 15 RPM and discourage bursts; 12 RPM sustained can still exhaust the reported 500 RPD in under an hour. At the proposed 3,000-token input and 1,024-token output ceilings, 12 requests use at most about 48K tokens by the design estimate before provider-specific counting. Cold starts and multiple instances reset or multiply local limits. The provider remains authoritative for project limits. No global or durable daily limit is provided. On provider `429` return a safe `Retry-After` only if usable, without a retry loop. Keep invocation user-initiated.

## Set Generator

### Candidate query and validation

1. Trim and validate the request, normalize for search only (NFC, case folding and collapsed whitespace), and retain at most six useful tokens and three two-word phrases after fixed Vietnamese/English stop words. Preserve Vietnamese diacritics in normal matching. Match literal tokens in English headword and Vietnamese gloss using parameters and escaped wildcard syntax. Exact phrase and whole-token signals outrank substring matches. Apply exact `VOCABULARY_MEANING.cefr_level` and `VOCABULARY.owner_id IS NULL`, and require provider eligibility for every projected field. No `TOPIC` join.
2. Use a bounded, read-only repository query over matching canonical senses. Rank by evidence strength descending, normalized headword, vocabulary ID, then meaning ID. If several senses qualify, use the best evidence for that headword and CEFR. Keep only one candidate per normalized headword (NFC, case-insensitive and whitespace-normalized). Start with 40 phrase/token candidates; if below the requested count, broaden once with unmatched useful tokens and literal substring matches in the two search fields. Merge and deduplicate with a ceiling of 60 unique candidates. Bound query time and projected fields. A bounded result does not bound the rows PostgreSQL may scan. Measure the plan and latency on representative data in authorized TEST before activation.
3. Project short sequential candidate IDs tied to vocabulary and meaning IDs within this request. Send only the short ID, headword, POS and short eligible gloss if needed for disambiguation. Budget roughly 3,000 input tokens including instructions and prompts, using conservative serialized-size bounds and a final size check; trim lower-ranked candidates at the boundary. Measure real tokenizer accounting separately. Prompts with weak lexical matches or only specialized synonyms can legitimately return partial or empty. This bounded design trades recall for payload and latency control and avoids a full CEFR catalog or resolving model-invented headwords.
4. Ask the model to select only relevant candidate IDs and return bounded title/description plus an ordered selection. Return `empty` without calling the provider when the prefilter finds no candidates. Reject out-of-catalog IDs, duplicate identifiers/headwords, oversized responses and lists exceeding `count` as invalid provider output. Confirm IDs and matching sense eligibility in a single repository recheck before hydration. Omit candidates that lost eligibility and report the resulting count. A short or empty valid list is a success; the model and the prefilter can miss relevant entries, and user preview is required before saving.

### Editor handoff

Use “Tạo bằng AI” beside the existing create action. Keep exactly three input fields, defaults A2 and 15, a ~500px modal on desktop and 16px side margins on mobile, with a scrollable body. Retain form values across errors, allow cancellation and explicit retry, and block duplicate submission. Show a clear `returned_count` notice for partial results. Keep the form open when empty with a suggestion to revise the request. Ignore stale results when the modal closes or the request changes.

Hydrate all rows from the server's projected candidates in one response. Mount the existing personal set editor with metadata and ordered item draft in memory. Reuse picker search/presentation and local draft add/remove callbacks without using the API that creates vocabulary against a persisted set ID. Existing canonical and requester-owned vocabulary remain available for manual selection under the existing private-set contract. The generator itself selects eligible canonical entries. Manual additions stay in ELVocab. Save only on explicit user confirmation through `POST /api/my/vocabulary-sets`, passing `name`, `description`, `cefr_level` and ordered `{ vocabulary_id }` items. Omit `topic_id` and cover fields. Owner and private visibility are set server-side, and the existing service validates references again. Show existing default cover and retain existing post-save cover controls. Preserve draft on save failure. If outcome is ambiguous, surface a check of My Sets before an explicit retry. No separate draft persistence endpoint or N+1 hydration calls.

## Vocabulary Assistant

### Trusted context and eligibility

The Prompt 339 design below lists the initial field candidates. Prompt 345-R2
sets the implemented outbound vocabulary payload to `word`, `part_of_speech`,
and `meaning_vi`. CEFR remains part of internal fingerprint verification.

Use the displayed sense ID passed into shared `FlashcardCard`. For NORMAL and set SRS, resolve the requested set with `findAccessibleSetForUser`, run the existing `authorizeSetActivity` check and verify actual membership. In Global Review, resolve the owned, active GLOBAL/SRS session, verify snapshot membership and reuse the current read-side Global Review authorization rule. If a learning context has become inaccessible, return the same generic response as an unknown ID. The [set learning service](../../backend/src/services/learning-service.js) and [session read service](../../backend/src/services/learning-session-service.js) show these checks. Add a narrowly scoped read-only projection if necessary. Do not reuse an operation that locks rows or emits learning evidence. Validate the sense belongs to the vocabulary and matches the same deterministic selection shown in Flashcard. A real request may include only approved canonical lexical fields needed for the explanation: headword, POS, gloss, CEFR, and optional approved pronunciation or example fields. Exclude user-owned vocabulary and its text. Canonical vocabulary inside a private set may qualify after set access and lexical rights checks; no private-set metadata goes to Google.

### Flashcard and modal

The following describes the Prompt 339 presentation. The accepted desktop
panel and narrow-screen modal are documented in the current
[UI specification](../UI_UX_SPEC.md#ai-vocabulary-assistant).

Draw the Ocean AI Sparkles pill directly after CEFR, with mobile text “AI” and accessible name “Giải thích AI”. Share the design with the Generator entry. Omit it when the capability or displayed sense eligibility is absent. Use a separate interaction target from the flip control while preserving the visual badge row and current card footprint. Keep at least 44px touch target and make the long POS label the shrinkable element while retaining its accessible text. Activate only on user request on the back face. Suspend learning key handlers while the dialog is open and preserve card, face and rating state. The ~540px dialog has 16px mobile margins, fixed header/footer, a scrolling body and accessible tabs “Cách dùng”, “Mở rộng”, “Ghi nhớ”. Support focus trap, tab keyboard navigation, Escape, and return focus to the trigger or current card if the trigger is gone. Close works during loading or error. Confirm geometry at 320/390/768/1440px in the implementation gate.

Request once for all tabs. Deduplicate pending requests, use AbortSignal and a generation guard tied to auth session, context and card, and ignore responses after close, card change or end. Under HD-77, cache successful results in RAM without time-based expiry, bounded to 32 entries. Scope the cache to the authenticated learning session and set/review context, with vocabulary and meaning IDs identifying each result. Evict the oldest stored entry at capacity and clear the cache on logout, account switch or learning lifecycle end. Never persist results or restore them through Global Review storage. Retry is explicit. Modal use performs no learning writes.

## Privacy and activation gates

For the real adapter, use a reviewed backend allowlist of eligible canonical senses and fields, keyed by source record identity and a fingerprint of the approved lexical content. The adapter fails closed if there is no reviewed artifact or the content changes. Synthetic fixtures suffice for mocked tests. Store provenance/permission in that artifact outside the database. Exclude CEFR-J material with unresolved usage permissions and any other material without documented rights for third-party processing. Preserve existing attribution, CEFR-J residuals and applicable Octanove ShareAlike obligations. Canonical status alone is insufficient.

Keep the Generator disclosure next to the input. The Assistant shows its
disclosure before the first uncached request in the current frontend login
session and starts that request only after explicit acknowledgement.
Acknowledgement is held in RAM against the auth store's opaque session
identity and the disclosure revision. It survives learning navigation but
resets on auth session replacement, account change, logout or confirmed
expiry. A full reload or a new tab starts with a fresh acknowledgement.
Require renewed acknowledgement if the disclosure or the approved fields
change. The notices describe Gemini data sharing, free-tier use and possible
human review. Learners are warned to avoid personal or sensitive content
and that AI may be wrong. Exclude account identifiers, credentials, session
tokens and learning history from provider payloads.
[Google Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms)
[Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)
[Vercel Functions limits](https://vercel.com/docs/functions/limitations)

The table records the initial Prompt 339 gates. See the current delivery
status above for later verification and decisions.

| Gate | Status and requirements |
| --- | --- |
| Technical design | **VERIFIED** against source at baseline for core integration points. New contracts and runtime behavior are planned. |
| Mock development | Design ready for separate implementation approval. No actual API call needed. |
| Real local/TEST | **BLOCKED** pending separate permission, an eligible adult audience/region and compliant use, reviewed eligible data and disclosure, confirmed model ID/project limits, secrets and zero-cost configuration. A controlled test must verify representative relevance and quality, payload, latency, 429 and abort behavior. No changes to registration are planned. |
| Public Production | **BLOCKED** pending explicit approval, provider terms and audience/region assessment (including age and paid-only regions), privacy and licensing clearance, actual quota/runtime verification and staged acceptance. Flags stay off. |

## Implementation checkpoints

| Prompt | Tasks and expected modules | Acceptance and STOP |
| --- | --- | --- |
| **340** | Wire settings and capability in `backend/src/create-app.js` and existing `/api/auth/me` controller/service mapping. Add `backend/src/routes/ai-routes.js`, `controllers/ai-controller.js`, `services/ai-service.js`, `services/gemini-provider.js` and `repositories/ai-vocabulary-repository.js`. Add frontend `services/ai-service.js`, generator dialog and draft editor in `frontend/src/vocabulary-sets/`, reusing picker and auth state. | Run focused tests on config fail-closed, access, origin/validation, upper bounds, abort/429/invalid provider response, deterministic candidate selection and CEFR, detail hydration and partial/empty, plus editor add/remove/save/cancel/failure and no early writes. Verify generator works with assistant disabled. Stop with implementation and mock evidence. |
| **341** | Add explanation route/service branch and read-only projections in learning/session repositories as needed, extend existing card projections with sense eligibility, and update shared `flashcard-presentation.jsx`, `learning-foundation-page.jsx`, `global-review-page.jsx` and new assistant modal/cache under `frontend/src/learning/`. | Mock tests for set and owned global access, wrong sense, user-owned or uncleared data, timeout/cancel/late response, account/context/end-of-session cache cleanup, one request for three tabs, focus/Escape and unchanged card/rating state. Stop with focused evidence. |
| **342** | Review complete feature diff and documentation; scoped unit/component or browser regression around affected modules and screens, `ui-ux-review` Focused, and scoped hygiene. | Verify both flags off preserve baseline, independent enablement, no accidental calls/writes, and real labels, responsive layouts, loading/error/retry with mock data at 320/390/768/1440px. Stop for HUMAN visual acceptance. Full CI and real provider checks belong to later authorized gates. |

Modules above are expected locations. Adapt to existing conventions if a planned file can be avoided. Each checkpoint requires its own implementation or test authorization. All three use mocks, with no schema, migration, Storage or dependency changes, no unrelated work, and no real provider calls, push, merge or deployment under this plan approval alone. See [API contract](../API_SPEC.md#ai-integration-v1) and [UI behavior](../UI_UX_SPEC.md#ai-integration-v1).

### Prompt 340 implementation checkpoint

The generator route, authenticated capability, frontend dialog and draft editor are implemented. The optional capabilities appear on `/api/auth/me` and the sign-in user projection, so enabled mock sessions can show the button immediately after sign-in. The prepared Gemini adapter is disconnected. Only server-side non-Production `createApp` composition can inject a mock; no environment value or HTTP input selects a provider. The assistant selector is parsed but no assistant route, UI or capability is enabled.

Candidate retrieval uses read-only parameterized queries with exact CEFR and canonical predicates, weighted word/gloss matching and deterministic ordering. It reads up to 40 initial candidates, expands once if needed and sends at most 60 with short IDs. The selected candidates are hydrated and rechecked in one bounded query. The implementation enforces a 6,000-byte combined instruction/schema/data cap before serialization as a conservative budget; real token counts may differ. Actual PostgreSQL behavior, collation, query cost and Gemini semantic relevance require separate verification. Current provider eligibility is limited to mock operation. Wiring the real adapter stays blocked until the reviewed data eligibility policy is implemented and verified.

The draft adds/removes existing vocabulary using the existing picker API without writing. A separate save keeps draft item order and omits topic and cover fields. An ambiguous save keeps the draft, shows a My Sets check message and never retries automatically. The ordinary personal set create and cover flows retain their existing payloads and UI. Full CI, real TEST/Gemini checks and public activation are outside Prompt 340.

Targeted evidence: backend Node **21/21 PASS** using fake Prisma/repositories, provider and loopback HTTP; frontend unit regression **24/24 PASS** for auth store and vocabulary-set service; mocked Chromium **8/8 PASS** for the explicit save flow, partial/empty/complete results, errors, cancellation, account changes and responsive dialog at 320/390/768/1440px. Scoped frontend ESLint and the local production build passed. Focused UI checks used Chromium and mock data. HUMAN visual acceptance is pending.

### Prompt 341 implementation checkpoint

The Vocabulary Assistant endpoint is implemented and shares provider contract,
request bounds, timeout/cancellation, error mapping and rate limiter with the
generator. `AI_VOCABULARY_ASSISTANT_ENABLED` controls it independently. Either
feature can use explicit non-Production mock injection. Both default off and
Gemini remains disconnected.

Set context checks current ownership/public access, membership and the same
CEFR authorization rule as learning through its read-only path. Global Review
checks an owned active SRS snapshot and rechecks the vocabulary's current
reachability. The backend checks the exact displayed sense using the same CEFR
priority and source order. Only headword, part of speech, Vietnamese gloss and
CEFR enter the mock provider payload. Card DTOs expose an optional eligibility
boolean only in the mock-enabled rollout. User-created vocabulary is excluded.
The third-party data eligibility policy still requires separate activation work.

The shared back face shows the AI button on eligible NORMAL, SRS and Global
Review cards. The first uncached request needs an explicit action after the
privacy disclosure. The modal suspends learning shortcuts, and its three tabs
reuse a single structured result. On close or identity change, pending requests
are canceled and late results discarded. Client cancellation cannot guarantee
that a dispatched call will not consume provider quota. Cache is scoped to the
authenticated learning session and vocabulary/meaning IDs, with a five-minute
TTL and 32 entries. No explanation is persisted. Learning writes, progression
and card navigation stay on their existing paths.

Targeted verification passed: **31/31** backend tests (10 Assistant, 21 Set
Generator/shared regression), **33/33** frontend unit/static regressions and
**10/10** Chromium mock scenarios. Browser coverage includes NORMAL, SRS,
Global Review, account switch, late response, short-viewport modal scrolling,
focus and responsive checks at 320/390/768/1440px. Scoped frontend ESLint and
production build passed. HUMAN visual acceptance remains pending.

### Prompt 342-HF-G synchronization

The isolated rehearsal reconciled Prompts 339–341 with approved dev
`784f5850c3ae5f3021a8da6092d12ceb599b1024` after the SRS Production hotfix.
It retains the dev session-scoped retry selection, Option A recovery and
original event/session identities alongside the existing AI modal and
keyboard guards. No feature or cache policy change is included. The
cache still has 32 entries and a five-minute TTL. Mock verification
includes AI modal opening and closing before a pending rating, explicit
SRS recovery to the replacement session, and Assistant use there without
rating or session mutations.

AI V1 remains PAUSED until HUMAN accepts the synchronization. Prompt 342
final integration verification and separate real-provider activation
gates remain pending. [Checkpoint](../FEATURE_STATUS.md#prompt-342-hf-g--ai-synchronization-with-the-srs-hotfix-2026-11-28)

### Prompt 342 final mock integration (HD-77)

HUMAN accepted the HF-G synchronization and approved removing the Assistant's
five-minute TTL. The 32-entry capacity, lifecycle cleanup and in-memory-only
policy still apply. Both AI features remain independently default-off and
available for local acceptance with an explicitly injected mock. Focused Node
and Chromium verification passed. The local mock stack started against the
guarded TEST target. HUMAN acceptance and the separate provider activation
gates are pending. [Verification record](../FEATURE_STATUS.md#prompt-342--ai-v1-final-mock-integration-2026-11-28)

### Prompt 342-R UI refinements

HUMAN approved the shared gradient for the two AI entry buttons, including
the scoped purple accent. The Assistant result dialog uses a fixed responsive
height across tabs and scrolls only the active content panel. Generator chips,
the prompt placeholder and the in-button loading state preserve existing
selection and cancellation behavior. The post-generation draft editor uses
keyboard-operable icon actions and still requires an explicit save. See
[UI specification](../UI_UX_SPEC.md#ai-integration-v1).

Focused Chromium mock verification covered 21 distinct scenarios across
320, 390, 768 and 1440px. Scoped ESLint and the frontend production build
passed. HUMAN re-acceptance remains pending. Real AI content quality is
NOT TESTED. [Verification record](../FEATURE_STATUS.md#prompt-342-r--ai-uiux-refinements-2026-11-28)

### Prompt 342-R2 final UX polish

The Ocean AI purple, indigo and sky-blue palette applies only to the
Generator and Assistant entry buttons. The final sRGB gradient uses
`#9C43EC`, `#5E61ED` and `#077BAD` for white-label contrast. The
Assistant acknowledgement follows the frontend login session and disclosed
scope. Result caching continues to follow the learning session. Confirmation
and retry are explicit, and opening an acknowledged explanation starts
loading directly when the cache misses.

Targeted Node and Chromium mocks, scoped ESLint and the frontend production
build passed. HUMAN acceptance is pending.
[Verification record](../FEATURE_STATUS.md#prompt-342-r2--ocean-ai-and-assistant-disclosure-2026-11-28)

### Prompt 343 local Gemini checkpoint

HUMAN mock acceptance passed. The Assistant disclaimer can use the full
footer width and the draft search field shows its new placeholder.

The local adapter uses the documented `gemini-3.5-flash-lite` model.
Authenticated `models.get` returned HTTP 200 with `generateContent`.
Google documents structured output and standard Free Tier availability
for the model. Project billing and quota are separate and remain unverified.
[Model capabilities](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)
[Project billing verification](https://aistudio.google.com/docs/billing#verify-billing)

The reviewed manifest format is `{ "version": 1, "senses": [...] }`. Each
entry has `vocabulary_id`, `meaning_id` and `sha256`. The hash is SHA-256
over the UTF-8 output of JavaScript
`JSON.stringify([word, part_of_speech, meaning_vi, cefr_level])` for the
exact approved values. Maintain the approval and provenance record
outside the repository. The app checks fingerprints before dispatch and
again when rehydrating a generated draft. No production dataset was
approved or provided for this gate.

Real generation remains blocked pending confirmation of the key's
Free Tier project, eligible local adult audience and authorized content.
The preflight made one metadata GET and zero generation requests.
The existing local stack remains mock-only. HUMAN real-content
acceptance and Production activation remain pending.

### Prompt 343-R real synthetic verification and local TEST gate

HUMAN confirmed the local key-to-project match for the Free Tier project
`elvocab-auth`, age 22, Vietnam and acceptance of the unpaid data terms
for controlled adult-only local testing. Using the existing adapter and
`gemini-3.5-flash-lite`, one Generator, one Assistant and one diagnostic
generation used synthetic input only. All returned HTTP 200 and structured
output. Generator relevance passed. The two Assistant samples had mixed
language-check results, so consistent Vietnamese quality is unverified.
The measured latencies, counts and limitations are recorded in
[Feature Status](../FEATURE_STATUS.md#prompt-343-r--gemini-free-tier-verification-and-test-eligibility-2026-11-28).

Provenance review covered the 1,163-row seed snapshot. The 145 Octanove
C1 senses match the public CSV on headword, POS, Vietnamese gloss and
CEFR. The artifact documents attribution, changes and ShareAlike.
The Octanove license does not itself give ELVocab a right to sublicense
the upstream material, while Google's API submission terms call for
sufficient rights to grant a sublicensable license. CEFR-J permissions
also remain unresolved for this use. No rights-cleared subset of
existing senses was established. The manifest format and ID/fingerprint
checks remain in force, with zero approved entries and no manifest issued.
[CC BY-SA 4.0 terms](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en)
[Google API submission terms](https://developers.google.com/terms#b_submission_of_content)

Keep the real local feature gates closed until an approved subset can be
matched to existing canonical TEST records and a nonempty manifest
validated. Continue mock acceptance on the existing local stack.

### Prompt 344 dataset preparation and HD-78 import gate

HD-78 authorizes preparation of a new, independently composed, AI-assisted
TEST dataset only. The draft holds 20 A2 travel, 20 B1 office and 20 B2
technology entries. The glosses, examples and translations were written
for this draft. CEFR and IPA are editorial estimates and no HUMAN or
dictionary verification is claimed.

Live bounded read-only TEST checks identified the partial unique lowercased
canonical word index and found no conflicts among 78 independently authored
candidates. The selected 60 passed structural and UTF-8 validation.
The Generator's existing lexical retrieval and manifest filters support
the planned subset. In an offline repository-ranking emulation with the
actual service and fake provider, each broad theme prompt offered 20 eligible
rows at counts 10, 15 and 20. A narrow account prompt offered six of 20.
Live ranking and model relevance with this subset still require verification.

The external `PROMPT345_IMPORT_AND_ACCEPTANCE_PLAN.md` in
`F:/ELVocab/Datasets/Processed/ELVocab_AI_TEST_HD78_DRAFT/` specifies
transactional import, exact ownership and recovery IDs, post-commit
verification, the existing manifest fingerprint contract and bounded HUMAN
acceptance. No import or generation was performed. HUMAN approval of the
exact dataset and separate TEST write authorization remain pending. HD-78
does not clear licensing for Production data.

### Prompt 345 approved TEST data and activation checkpoint

HUMAN approved the eight specific edits and the controlled import and Gemini
processing of the resulting 60-entry HD-78 dataset. The approved snapshot is
`ELVocab_AI_TEST_Vocabulary_60_APPROVED.json` with SHA-256
`CFEAD502E7829D385F917403AE57DAFED0DA9394B902D3EF41EB09F58CB4B8E8`.
The original draft remains preserved.

Exactly 243 records were committed once to TEST
`afyqslnhjiykkjogaqpy`. Independent verification matched the imported
rows and preserved preexisting-row fingerprints across 23 tables.
The local recovery ledgers, cleanup plan, verification record and approved
manifest are under
`F:/ELVocab/Datasets/Processed/ELVocab_AI_TEST_HD78_APPROVED/`.
The unchanged manifest reader verified exactly 60 current sense
fingerprints and rejected an altered gloss and an unapproved ID.
Actual TEST service paths with a fake provider exercised outbound content
boundaries, private-set access and the no-provider path for an empty draft.

Use the provider only for the approved HD-78 subset during controlled
local acceptance. The independently authored TEST dataset does not
resolve authorization to send existing CEFR-J or Octanove content.

### Prompt 345-D scope revision (HD-79), data strategy and remediation roadmap

**Checkpoints:** 345-R (runtime investigation; AI-01 inconclusive), 345-S (YAML frontmatter added to six `.agents/skills/*/SKILL.md` files byte-for-byte), and 345-B (HUMAN 45/45 SHA-256 backup at `F:/ELVocab/Backups/AI-345-B-20261129-093211-708`).

**HD-79 V1 scope revision:**
- **AI Vocabulary Assistant** is the sole V1 release target (Flashcard in NORMAL, SRS, and Global Review; tabs `Cách dùng`, `Mở rộng`, `Ghi nhớ`; auth, rate limiting, session-scoped cache, cancellation, stale-response protection, structured output, and explicit user-triggered generation preserved).
- **AI Set Generator** is **DEFERRED — Future Work**. Preserve all existing Generator code and tests without deletion, rollback, or refactoring; keep `AI_SET_GENERATOR_ENABLED=false` for V1; keep manual set creation unaffected; verify disabled behavior in an authorized test gate.
- **Database and manifest:** No schema/Prisma changes; preserve Production vocabulary and the 60 imported HD-78 TEST entries; keep the approved-senses manifest and SHA-256 fingerprint enforcement in place until a safe replacement is explicitly approved; keep both Production flags OFF.

**Data-minimization strategy and unresolved rights:**
- Current outbound Assistant payload (`ai-service.js` `explanationData`) sends `{ word, part_of_speech, meaning_vi, cefr_level }` plus static `EXPLANATION_INSTRUCTION` and `EXPLANATION_SCHEMA`.
- Proposed minimal payload removes `cefr_level` and retains `{ word, part_of_speech, meaning_vi }` (or minimum independently authorized meaning cue) to disambiguate polysemous words (`bank`, `light`, `run`). Dataset CEFR, IPA, original examples, translations, original context, internal IDs, user identity, and learning history are excluded.
- Removing `cefr_level` reduces exposure but does **not** establish legal clearance for existing canonical vocabulary (1,018 CEFR-J + 145 Octanove CC BY-SA 4.0 non-sublicensable senses vs. Google API submission terms). Production data activation remains **BLOCKED** without documented rights clearance or a separately approved manifest.

**Remediation roadmap (AI-01 through AI-04):**
1. **AI-01 (First-request HTTP 503):** Add sanitized metadata-only diagnostics (`stage`/`reason` enum, `durationMs`, non-200 provider `httpStatus`, `abortedStage`) in controller/service/provider without logging raw errors, stack traces, prompts, vocabulary, credentials, or PII, and without changing DB timeouts or adding auto-retries.
2. **AI-02 (Missing Vietnamese diacritics):** Update `EXPLANATION_INSTRUCTION` to explicitly require natural Vietnamese with full standard diacritics (`dấu tiếng Việt`), without blanket accent-rejection or auto-regeneration.
3. **AI-03 (Panel presentation):** Replace the obstructive modal with a responsive side/bottom panel beside the Flashcard (desktop side-by-side split, tablet adaptive split/drawer, mobile non-obstructive bottom sheet/inline panel), subject to separate UI design and implementation approval.
4. **AI-04 (Explanation quality):** Verify semantic accuracy, correct sense, natural Vietnamese, useful examples, and accurate mnemonic guidance on representative real outputs.

**Next authorized gates:**
1. **Implementation & Local TEST Gate:** Apply AI-01 sanitized diagnostics, AI-02 prompt instruction update, and (once UI design is approved) AI-03 panel layout; verify `AI_SET_GENERATOR_ENABLED=false` isolation and AI-01/02/04 in controlled local TEST.
2. **DOC Reconciliation Gate:** Reconcile `docs/API_SPEC.md`, `docs/ARCHITECTURE.md`, and `docs/UI_UX_SPEC.md` with HD-79 and AI-03.
3. **Production Activation Gate (BLOCKED):** Requires data-submission rights clearance, Gemini API terms/Free Tier/audience verification, Production disclosure, runtime/quality sign-off, and explicit HUMAN approval.

### Prompt 345-R2 diagnostic and instruction remediation

- **Sanitized diagnostics (AI-01):** `gemini-provider.js`, `ai-service.js`, and `ai-controller.js` now classify failures into allowlisted diagnostic `reason` values (`repository_error`, `provider_http_status`, `provider_transport`, `provider_timeout`, `client_aborted`, `provider_invalid_output`, `invalid_input`, `context_not_found`, `rate_limited`, `feature_disabled`, `unexpected_internal`) with `durationMs` and bounded upstream `httpStatus`, without exposing internal metadata to clients or logging raw errors/secrets. AI-01 root cause remains **INCONCLUSIVE** pending controlled runtime reproduction.
- **Instruction & data minimization (AI-02 / HD-79):** `EXPLANATION_INSTRUCTION` explicitly requires natural Vietnamese with full standard diacritics/tone marks and no longer refers to a supplied CEFR level; outbound Assistant `data` is restricted to `{ word, part_of_speech, meaning_vi }`. Per HUMAN decision, `permitsSense` continues to receive `{ ...data, cefr_level }` so `ai-approved-senses.js` and the existing manifest/fingerprint tuple remain unchanged.
- **Targeted mock verification:** `node --test --test-concurrency=1 test/ai/ai-vocabulary-assistant.test.js test/ai/ai-set-generator.test.js` passed **35/35** (12 Assistant + 23 Generator). Real Gemini Vietnamese quality (AI-02/AI-04), AI-03 side-panel UI (`DESIGN PENDING`), Generator release (`DEFERRED`), and Production activation (`BLOCKED`) remain pending.

### Prompt 345-R3A-R & 345-R3 AI-01 root cause and repository fix

- **Root cause (VERIFIED at repository layer):** Cold `findExplanationVocabulary` failed with Prisma `P2028` (`timeout: 2500` / `maxWait: 500`) due to remote pooler acquisition (`txAcquireMs` `~2.0–2.2s`) and cumulative in-transaction round-trips (`txSetupMs` + `authzMs` + `vocabMs` `~2.4–4.3s`).
- **Implemented remediation:** Added sanitized repository phase/code diagnostics (`P2024`, `P2028`, `P1001`, `P1017`, `57014`, `55P03`, fallback `unknown`; monotonic `txAcquireMs`, `txSetupMs`, `authzMs`, `vocabMs`, `txFinalizeMs`, `repoTotalMs`) and adjusted `findExplanationVocabulary` transaction limits to `{ maxWait: 3000, timeout: 7000, isolationLevel: "RepeatableRead" }` within the existing 14s route deadline.
- **Verification:** Mock tests **36/36 PASS**; cold TEST repository check **PASS** (`cold_1: 5,236 ms`, `warm_2: 2,059 ms`, 0 Gemini calls, 0 DB writes). Authenticated end-to-end Assistant verification after the fix and Generator runtime isolation remain **NOT TESTED**; AI-03 (`DESIGN PENDING`), AI-04 (`OPEN`), Generator (`DEFERRED`), and Production (`BLOCKED`) remain unchanged.

### Prompt 345-R4 Assistant side panel & responsive completion

- **Responsive layout strategy:** `AiExplanationDialog` measures the Flashcard `.learning-flip-stage` bounding rect (`anchorRef`) and switches to a fixed non-modal right-side `<aside>` panel (`320–400px` wide, 16px gap, top-aligned) when `viewportWidth - rect.right - 16 - 16 >= 320` (`1280px+` on standard centered card), and uses the `<dialog>` modal below that threshold (`320/390/768/1024/1279px`), preserving state and active tab across resizes.
- **Verification:** Unit tests **3/3 PASS**, scoped ESLint **PASS**, Playwright Chromium (`e2e/auth/ai-vocabulary-assistant.spec.js`) **20/20 PASS**, `npm run build` **PASS**. HUMAN visual acceptance for AI-03, authenticated end-to-end runtime verification of the 345-R3 fix, broader AI-02/AI-04 quality, Generator (`DEFERRED`), and Production activation (`BLOCKED`) remain pending.

### Prompt 345-R4-F — Assistant panel remediation

- Restore logical focus during panel/modal switches, with the close button as fallback. The native modal contains focus. Desktop Escape from a learning control closes the panel and keeps focus on that control.
- Follow Flashcard geometry on learning-region scroll, coalescing remeasurement by animation frame and keeping the existing horizontal threshold, gap and width.
- Abort and detach the pending request on unmount. Only a current successful response enters the in-memory cache. Results survive a remount of the same active learning context under the same login, with HD-77 invalidation on learning context or authentication changes.
- Version the disclosure as `gemini:word,pos,meaning-vi:v2` and describe only the three vocabulary fields sent to Gemini. CEFR stays in internal fingerprint verification.
- Targeted verification passed with 3/3 unit tests, 22/22 mock Chromium scenarios, scoped ESLint and the production build. HUMAN visual acceptance and authenticated real-stack verification remain pending.

### Prompt 346 — Assistant final runtime verification

- HUMAN accepted the 345-R4-F Assistant UI. The guarded TEST project and the 60-entry approved manifest passed offline preflight. The existing resolver accepted `gemini-3.5-flash-lite` with Assistant ON and Generator OFF.
- **BLOCKED** at authenticated preflight. A supported sign-in for the TEST account that owns the HD-78 sets was unavailable. Gemini usage was **0/6**. No authenticated runtime requests or TEST data mutations were made. The existing local mock preview was preserved.
- Repository and browser latency, real response quality, consent/cache, the authenticated write boundary, and Generator isolation and manual creation remain **NOT TESTED** in the real-provider runtime. Resume with an authorized sign-in for the HD-78 TEST owner and a fresh preflight. AI V1 remains **IN_PROGRESS**, Generator **DEFERRED**, Production activation **BLOCKED**.

### Prompt 346-R — Authenticated handoff and Generator isolation

- The authorized owner signed in on TEST. The post-login snapshot showed only one new authentication session. All three owned HD-78 sets were accessible, with Assistant ON and Generator OFF.
- Generator verification passed. The entry was absent and an authenticated endpoint probe returned `503 AI_DISABLED` with no draft or provider call. Manual creation opened and was cancelled, with save **NOT TESTED**. No database change was observed during these checks.
- The request guard blocked a background POST and closed the first ephemeral browser. The next handoff explicitly guards notification refresh. Assistant learning, consent/cache, real responses and their timing remain **NOT TESTED**. Gemini usage is **0/6**.

### Prompt 346-R — Second authenticated runtime attempt

- Reauthentication added only one TEST authentication session. The guarded browser then blocked a learning POST during Flashcard initialization. A follow-up READ ONLY snapshot found no change across 19 observed groups or XP total, with no new learning session or acknowledged flip.
- The exact CEFR start-pass service returned `CEFR_PASS_NOT_FOUND` on all three private HD-78 sets under READ ONLY. This is the expected fallback to ordinary learning. The blocked browser request was recorded only as a learning POST, so its exact endpoint is unconfirmed. A subsequent runtime attempt should record the sanitized route and accommodate the exact private-set CEFR fallback under a read-only guard.
- Assistant runtime remains **BLOCKED** at guarded initialization with **0/6** Gemini attempts. The existing authenticated Generator isolation evidence remains valid. Manual save and the remaining live Assistant acceptance criteria are **NOT TESTED**. Runtime processes were stopped.

### Prompt 346-R2 — Corrected runtime harness, HUMAN login handoff

- Allow the exact private-set start-pass POST through the real handler under PostgreSQL READ ONLY. Accept `404 CEFR_PASS_NOT_FOUND` as the ordinary-learning fallback. Scope ordinary session creation and NORMAL reveal acknowledgement to the selected HD-78 set, observed session and approved vocabulary. Keep unrelated POST, PUT, PATCH and DELETE operations blocked.
- Logging retains only method, parameterized route, decision, safe status and timing. The temporary guard restricts notification refresh, broader network activity and non-scope mutations during the verification window. The pending signed-in execution will verify the actual HTTP sequence and database boundaries.
- Temporary policy checks passed 16/16. The live READ ONLY probe and pre-login snapshot passed against guarded TEST. The isolated Chromium is paused at HUMAN login. Gemini usage is **0/6**. Reuse Generator isolation and manual form availability from the prior authenticated run.

### Prompt 346-R2 — Dashboard diagnosis and authenticated Assistant sample

- The five Dashboard data reads returned HTTP `200` in the existing authenticated browser once the handoff gate opened. The pre-confirmation guard caused the Dashboard display errors. The exact CEFR POST ran under READ ONLY and returned `404 CEFR_PASS_NOT_FOUND` before the ordinary-learning fallback.
- Real Gemini returned a valid A2 `bus shelter` explanation on one attempt. Browser click-to-response was 12,427 ms, backend HTTP 12,309 ms, service 11,721 ms and provider headers 8,892 ms. Consent dismissal, all three tabs and cached reopen behaved as expected. The response was broadly accurate with a minor overstatement about seating and literal Vietnamese phrasing.
- Snapshot differences were limited to one authentication session, four learning sessions, 40 snapshot items and explicitly acknowledged NORMAL reveal evidence across two sets. No changes were observed during Dashboard reads or Assistant use. The driver timed out at B1 after a full navigation because it only handled consent on the first sample. The temporary runtime was stopped with **1/6** Gemini attempts used. B1/B2 and genuinely cold database timing remain pending.

### Prompt 346-R3 — HUMAN-assisted B1 and B2 handoff

- Keep the verified route policy and READ ONLY CEFR fallback. Use the ordinary SRS Flashcard path once per remaining set and skip ratings and NORMAL mode switching. Sample B1 `meeting agenda` and B2 `account recovery`, with consent handled by HUMAN according to the displayed state.
- The isolated TEST monitor gates one approved request at a time. It records actual Gemini attempts and scope-limited snapshots and measures the existing Assistant repository transaction without changing its options. Session or backend freshness does not establish a cold database connection.
- Pre-login baseline is complete and the browser is awaiting HUMAN sign-in. Cumulative Gemini use is **1/6**. The A2 latency margin and qualification about seating remain recorded. B1 and B2 are untested at this handoff.

### Prompt 346-R3 — Remaining runtime acceptance results

- B1 `meeting agenda` and B2 `account recovery` both passed with authenticated HTTP `200`, valid structured explanations and one provider attempt each. Cumulative AI Assistant usage across A2, B1 and B2 was **3/6** with no retries.
- Repository / backend HTTP / browser / provider header times were 2,791 / 11,975 / 12,002 / 8,685 ms for B1 and 3,329 / 7,339 / 7,350 / 3,331 ms for B2. The first and subsequent Assistant requests followed authenticated reads. Cold database timing remains **NOT TESTED**, and the prior A2 latency margin remains a risk.
- Vietnamese usage and examples matched the selected canonical senses for both samples. “Lịch trình chi tiết” in the B1 mnemonic is narrower than agenda usage, and part of the B2 phrasing is repetitive. The A2 note about seating still applies.
- R3 added one authentication session, two SRS sessions and 20 snapshot items. The read-only snapshots show no changes after either SRS flip or Assistant interaction. The runtime was stopped with three unused provider attempts.
- **READY FOR FINAL REVIEW**, with manual set save and real-provider cancellation still **NOT TESTED**. AI V1 remains **IN_PROGRESS**, Generator **DEFERRED**, and Production activation **BLOCKED**.

### Prompts 347 and 348 — Final review and documentation reconciliation

- Checkpoint 347 passed with no **MUST FIX** findings. Its documentation-only
  **SHOULD FIX** finding concerned the older mock-only description and the
  release scope in the API, Architecture and UI specifications.
- Prompt 348 reconciles those specifications with HD-79, controlled TEST
  verification and the accepted Assistant UI. The [current status and
  limitations](../FEATURE_STATUS.md#ai-integration-v1-current-status) carry
  forward the three successful samples, 3 of 6 authorized provider calls
  with no retries, and the prior latency and quality observations.
- HUMAN final acceptance and Git integration remain pending. A separate
  authorization is required for the COMMIT gate. Production activation
  remains **BLOCKED**.

### HUMAN final acceptance and COMMIT authorization

HUMAN accepted the documented verification limits and residual risks and
authorized two local commits, one for AI Integration V1 and one for the
agent skill metadata. Push, merge and deployment require separate
authorization. Git integration remains pending, and Production activation
remains **BLOCKED**.
