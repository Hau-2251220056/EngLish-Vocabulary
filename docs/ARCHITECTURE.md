# ARCHITECTURE — English Vocabulary Learning Platform

> Tài liệu định nghĩa kiến trúc kỹ thuật và các nguyên tắc xây dựng hệ thống.
>
> AI Agent MUST read this document together with `PROJECT_OVERVIEW.md` before planning or implementing technical changes.
>
> `PROJECT_OVERVIEW.md` defines **WHAT** the system does.
>
> `ARCHITECTURE.md` defines **HOW** the system is structured.
>
> AI Agent MUST NOT change the architecture, technology direction, or architectural principles defined in this document without explicit approval from the developer.

---

# 1. Architecture Overview

English Vocabulary Learning Platform sử dụng mô hình **Client–Server Architecture**.

Hệ thống được chia thành các thành phần chính:

```text
┌─────────────────────────────┐
│          Frontend           │
│        React + Vite         │
└──────────────┬──────────────┘
               │
               │ HTTPS / REST API
               ▼
┌─────────────────────────────┐
│           Backend           │
│      Node.js + Express      │
└──────────────┬──────────────┘
               │
               │ Database Access
               ▼
┌─────────────────────────────┐
│        PostgreSQL DB        │
│          Supabase           │
└─────────────────────────────┘

Frontend chịu trách nhiệm về giao diện và trải nghiệm người dùng.

Backend chịu trách nhiệm xử lý business logic, authentication, authorization, validation và giao tiếp với database.

PostgreSQL chịu trách nhiệm lưu trữ dữ liệu của hệ thống và được triển khai trên Supabase.

Nguyên tắc tổng quát:

Frontend
    ↓
Backend API
    ↓
Business Logic
    ↓
Database / External Services

Frontend MUST NOT truy cập trực tiếp PostgreSQL database.

Mọi thao tác liên quan đến business data phải thông qua Backend API.

2. Technology Stack
2.1. Frontend

Công nghệ chính:

React
Vite
JavaScript
Tailwind CSS

Frontend chịu trách nhiệm:

Rendering UI
User interaction
Client-side state
Gọi Backend API
Hiển thị vocabulary
Flashcard
Quiz
Pronunciation learning
Learning progress
Streak / XP / Level
Achievement
Vocabulary Set
Community features
Admin interface

Hệ thống hiện tại chỉ có 2 quiz type:

Vietnamese → English
Unscramble Word

Pronunciation là một learning module riêng, không được xem là quiz type thứ ba.

Frontend MUST NOT truy cập trực tiếp PostgreSQL database.

Mọi thao tác liên quan đến business data phải thông qua Backend API.

2.2. Backend

Công nghệ chính:

Node.js
Express.js
RESTful API
Prisma ORM

Backend chịu trách nhiệm:

Authentication
Authorization
Business logic
Request validation
Vocabulary management
Vocabulary meanings and examples
Pronunciation metadata and authorized Learning reads; Speaking Practice V1 recognition remains inside the approved browser-native frontend exception
Learning progress
Quiz processing
Spaced Repetition
XP / Level / Streak
Achievement
Vocabulary Set
Community features
Admin operations
External service integration khi được phê duyệt
Error handling

Backend là nơi thực thi các business rules quan trọng của hệ thống.

Backend MUST là security boundary của hệ thống.

2.3. Database

Database chính:

PostgreSQL
Supabase PostgreSQL

PostgreSQL được sử dụng vì hệ thống có nhiều dữ liệu có quan hệ rõ ràng giữa các domain.

Ví dụ:

User

 ├── Learning Progress
 ├── Quiz Attempts (future/deferred; not materialized in Quiz V1)
 ├── Streak
 ├── Achievements
 └── Vocabulary Sets


Vocabulary

 ├── Meanings
 ├── Examples
 └── Learning Progress


Vocabulary Set

 └── Vocabulary Set Items
      └── Vocabulary

Pronunciation information của vocabulary được lưu trong VOCABULARY, ví dụ:

VOCABULARY

 ├── phonetic
 └── pronunciation_url

Database schema chi tiết được định nghĩa trong:

docs/DATABASE.md
3. Layered Backend Architecture

Backend sử dụng Layered Architecture nhằm tách biệt trách nhiệm giữa các thành phần.

Luồng xử lý chính:

HTTP Request
      ↓
    Route
      ↓
  Middleware
      ↓
  Controller
      ↓
   Service
      ↓
Repository / Data Access
      ↓
 PostgreSQL

Các layer MUST có trách nhiệm rõ ràng và không nên chứa logic thuộc về layer khác.

Không bắt buộc mọi feature phải tạo đầy đủ một layer riêng nếu điều đó không mang lại giá trị thực tế.

Ưu tiên giữ architecture nhất quán nhưng tránh tạo abstraction không cần thiết.

3.1. Route Layer

Route chịu trách nhiệm:

Định nghĩa endpoint
Mapping endpoint tới controller
Gắn middleware cần thiết

Route MUST NOT chứa business logic phức tạp.

Ví dụ:

GET    /api/admin/vocabulary
GET    /api/admin/vocabulary/:vocabularyId
POST   /api/admin/vocabulary
PATCH  /api/admin/vocabulary/:vocabularyId
DELETE /api/admin/vocabulary/:vocabularyId
3.2. Middleware Layer

Middleware xử lý các concern dùng chung.

Các middleware có thể bao gồm:

Authentication
Authorization
Request validation
Error handling
Logging
Rate limiting nếu cần

Middleware MUST được sử dụng cho các logic có tính cross-cutting thay vì lặp lại logic ở nhiều controller.

Không tạo middleware riêng nếu logic chỉ phục vụ một business case đơn giản và có thể xử lý rõ ràng ở layer phù hợp.

3.3. Controller Layer

Controller chịu trách nhiệm:

Nhận HTTP request
Đọc parameters / body / query
Gọi service tương ứng
Trả HTTP response
Mapping error thành HTTP response phù hợp

Controller MUST NOT chứa business logic phức tạp.

Controller MUST NOT trực tiếp thực hiện các database query phức tạp.

3.4. Service Layer

Service là nơi chứa business logic của hệ thống.

Ví dụ:

VocabularyService
QuizService
LearningService
SpacedRepetitionService
PronunciationService
StreakService
AchievementService
VocabularySetService
CommunityService
AdminService

Service có thể:

Kiểm tra business rules
Tính toán kết quả
Điều phối nhiều repository
Thực hiện transaction khi cần
Gọi external service thông qua abstraction phù hợp

Business logic MUST được ưu tiên đặt tại Service Layer.

Không nên tạo service chỉ vì muốn tăng số lượng abstraction.

Service chỉ nên được tách khi có trách nhiệm nghiệp vụ rõ ràng.

3.5. Repository / Data Access Layer

Repository/Data Access chịu trách nhiệm giao tiếp với database thông qua Prisma hoặc abstraction phù hợp.

Repository có thể:

Query data
Insert data
Update data
Delete data
Thực hiện database operations cần transaction

Ví dụ:

UserRepository
VocabularyRepository
LearningProgressRepository
QuizRepository
AchievementRepository
VocabularySetRepository
CommunityRepository

Repository MUST NOT chứa business rules của application.

Business decisions phải được xử lý tại Service Layer.

Không bắt buộc mọi database operation đơn giản phải tạo một repository riêng.

Repository nên được sử dụng khi việc tách data access mang lại lợi ích về:

Reusability
Testability
Maintainability
Separation of concerns

Tránh tạo repository chỉ để tăng số lượng abstraction.

4. Frontend Architecture

Frontend sử dụng component-based architecture.

Luồng xử lý cơ bản:

Page
  ↓
Component
  ↓
Hook / State
  ↓
Service
  ↓
Backend API

Suggested structure:

src/

├── assets/
├── components/
├── pages/
├── layouts/
├── hooks/
├── services/
├── contexts/
├── utils/
├── constants/
├── routes/
└── ...

Cấu trúc thực tế có thể thay đổi trong phạm vi hợp lý nếu không phá vỡ architectural principles.

4.1. Pages

Pages đại diện cho các màn hình hoặc route chính của hệ thống.

Ví dụ:

Home
Login
Register
Vocabulary
VocabularySet
Learning
Quiz
Progress
Profile
Community
Admin

Pronunciation có thể là một screen/module bên trong Learning flow và không bắt buộc phải là một main navigation page hoặc route riêng.

Không nhất thiết mỗi component nhỏ phải trở thành một page.

Chi tiết user flow và UI behavior được định nghĩa trong:

docs/UI_UX_SPEC.md
4.2. Components

Components chịu trách nhiệm cho các UI element có thể tái sử dụng.

Ví dụ:

Flashcard
QuizInput
VocabularyCard
ProgressCard
StreakCard
AchievementCard
VocabularySetCard
PronunciationPractice

Components SHOULD be reusable khi cùng một UI hoặc behavior xuất hiện ở nhiều nơi.

Không tạo abstraction chỉ để tránh vài dòng code nếu abstraction đó làm code khó hiểu hơn.

4.3. Services

Frontend services chịu trách nhiệm giao tiếp với Backend API.

Ví dụ:

authService
vocabularyService
quizService
learningService
pronunciationService
achievementService
vocabularySetService
communityService
adminService

API calls SHOULD NOT được viết trực tiếp trong các UI components nếu có thể tách thành service hoặc hook phù hợp.

The service names above are architectural examples, not a statement that every service exists. Speaking Practice V1 does not create Backend `PronunciationService` or Frontend provider-API `pronunciationService`; it composes the existing Learning service with frontend-only recognition/playback modules.

Frontend service không được chứa business rules quan trọng của hệ thống.

Frontend chỉ thực hiện client-side logic phục vụ UI/UX.

Backend vẫn là source of truth cho business logic.

5. Authentication and Authorization

Hệ thống có hai role:

USER
ADMIN

Role được lưu trong database.

Authentication

Authentication dùng để xác định danh tính người dùng.

Các API yêu cầu đăng nhập MUST kiểm tra authentication trước khi xử lý request.

Authorization

Authorization dùng để kiểm tra quyền truy cập.

Ví dụ:

USER

├── Learning
├── Quiz
├── Pronunciation
├── Vocabulary Set
├── Progress
├── Streak
├── Achievement
└── Community


ADMIN

├── User Management
├── Vocabulary Management
├── Vocabulary Set Management
├── Community Management
└── System Data Management

Backend MUST là security boundary.

Frontend chỉ dùng authorization để điều khiển UI/UX và navigation.

Không được coi frontend authorization là cơ chế bảo mật duy nhất.

6. API Architecture

Backend cung cấp RESTful API cho frontend.

API sử dụng prefix:

/api

Ví dụ:

/api/auth
/api/users
/api/admin/vocabulary
/api/vocabulary-sets
/api/learning
/api/quiz
/api/progress
/api/users/me/streak
/api/achievements
/api/community
/api/admin

API MUST:

Sử dụng HTTP methods phù hợp.
Sử dụng HTTP status codes nhất quán.
Validate input.
Kiểm tra authentication đối với protected endpoints.
Kiểm tra authorization đối với role-protected endpoints.
Trả response có cấu trúc nhất quán.
Sử dụng centralized error handling.

API contract chi tiết được định nghĩa riêng trong:

docs/API_SPEC.md

API design MUST phù hợp với business requirements trong PROJECT_OVERVIEW.md.

7. Database Architecture

Database sử dụng relational model của PostgreSQL.

Các domain chính:

Users

Vocabulary

Vocabulary Meanings

Vocabulary Examples

Vocabulary Sets

Vocabulary Set Items

Learning Progress

Quiz Attempts (future/deferred; not materialized in Quiz V1)

Streak

Achievement

User Achievement

Community Posts

Community Comments

Database MUST đảm bảo:

Referential integrity
Appropriate constraints
Appropriate indexes
Consistent naming
Data validation ở mức database khi phù hợp

Không nên sử dụng database constraint để thay thế hoàn toàn business validation tại Backend.

Chi tiết entity, field, relationship, constraint và index được định nghĩa trong:

docs/DATABASE.md

AI Agent MUST NOT tự ý tạo thêm database entity chỉ để phục vụ implementation convenience nếu entity đó chưa được xác định trong scope hoặc approved PLAN.

8. Business Logic Architecture

Business logic phải được xử lý chủ yếu tại Backend Service Layer.

Ví dụ:

Quiz
Request

  ↓

Quiz Controller

  ↓

Quiz Service

  ↓

Check Answer

  ↓

Validate question revision and expected Progress revision

  ↓

Calculate transient result and Unicode code-point feedback

  ↓

Transactionally update current USER Learning Progress exactly once

  ↓

Response

Hệ thống hiện tại chỉ hỗ trợ:

1. Vietnamese → English
2. Unscramble Word

Đối với các quiz dạng nhập đáp án, per-character feedback có thể được tính toán bằng cách so sánh câu trả lời của người dùng với đáp án đúng.

Thông tin feedback này không yêu cầu một database table riêng trong v1.

Quiz V1 is exposed only to authenticated `USER` accounts through `GET /api/quiz/sets/:setId/questions` and `POST /api/quiz/answers`. The service reuses existing public-System/owned-private Set authorization, explicit Set Item ordering, deterministic Vocabulary content and per-USER/per-Vocabulary Learning Progress.

Question loading is read-only and structurally excludes canonical-answer fields. The transient UUID `run_id` and opaque `question_revision` require no persistent Quiz Session. Answer submission is the sole Quiz mutation path; it re-authorizes access/membership and applies correctness plus the existing `event_id`/`expected_revision` concurrency contract in one transaction.

For active Quiz V1, `MULTIPLE_CHOICE` replaces the historical typed-answer and Unscramble modes. The Backend selects deterministic primary Meanings, prefers Set-local distractors, uses canonical-only outside-Set fallback, excludes ambiguous labels and foreign-private data, derives opaque deterministic choice IDs, and reconstructs the question before grading. The Frontend owns only accessible single-choice interaction and transient run presentation; it does not select correct answers or grade authoritatively.

No Quiz Session/Attempt/history table, XP/gamification service, SRS algorithm, Pronunciation integration or third Quiz type belongs to Quiz V1 architecture.

Spaced Repetition
Quiz / Learning Result
        ↓
Learning Service
        ↓
Spaced Repetition Service
        ↓
Calculate next review
        ↓
Update Learning Progress
Streak
Learning Activity
       ↓
Streak Service
       ↓
Check today's activity
       ↓
Update streak
       ↓
Evaluate achievement / XP

Business rules MUST NOT được duplicate giữa Frontend và Backend.

Frontend có thể thực hiện validation phục vụ UX, nhưng Backend MUST luôn validate lại dữ liệu quan trọng.

9. Speaking Practice V1 Architecture

Pronunciation là một learning module riêng, không phải quiz type.

Luồng V1:

Vocabulary

    ↓

Model Pronunciation

    ↓

User listens

    ↓

Explicit USER Speak action and first-use disclosure

    ↓

Browser-native `SpeechRecognition` / `webkitSpeechRecognition` (`en-US`)

    ↓

Conservative transcript classification and transient feedback

Frontend composition follows:

```text
protected USER route
  → page session and authorized `NORMAL` Learning GET
  → integrated Speaking controller
  → reference playback coordinator + recognition attempt controller
  → browser adapter
  → conservative classifier
  → pure presentation mapping and React UI
```

The aggregate controller owns Set/Vocabulary identity, generation, target changes and mutual exclusion. Reference playback prefers `pronunciation_url`, falls back to English browser `speechSynthesis`, and is cancelled before recognition starts. Recognition cancellation/disposal detaches native handlers and rejects stale callbacks, timers and Promise continuations.

`Stop` uses bounded finalization so a delayed final transcript may still settle. An explicitly stopped empty attempt returns to Ready without assessment. `Retry` always requires an explicit User action. Exit, target replacement, hidden-page handling and unmount dispose active recognition/playback; late native callbacks cannot revive a disposed or replaced session.

The four terminal transcript classifications are `PRIMARY_MATCH`, uncertain `ALTERNATIVE_MATCH`, `NO_MATCH` and `INCONCLUSIVE`. They do not represent acoustic accuracy, pronunciation scores or pass/fail.

Model pronunciation information được lưu trong VOCABULARY, ví dụ:

phonetic
pronunciation_url

User pronunciation attempt không được lưu thành database entity riêng trong V1. Audio/transcript/result không được gửi tới ELVocab Backend hoặc persistence; Speaking Practice creates no Learning event or Progress/SRS/XP/Streak/Achievement mutation.

Nếu sau này cần lưu lịch sử pronunciation attempt, việc bổ sung entity/table phải được developer phê duyệt trước.

The only V1 exception is direct browser-native recognition. Browser-vendor audio processing may be remote. V1 adds no provider HTTP integration, API key, Backend speech processing or audio upload.

Local development uses the existing frontend/backend entry points and a localhost origin. After independently confirming the dedicated TEST database and its fail-closed guards, the guarded local review environment uses Backend port `5000` and Vite on `127.0.0.1:5173`:

```powershell
cd backend
node --env-file=.env.test src/main.js

cd ../frontend
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Vite's relative `/api` proxy targets `http://localhost:5000` by default. Do not start the Backend command until `NODE_ENV=test`, required TEST safety flags and a dedicated non-shared TEST database are verified without printing secrets. Automated verification uses deterministic fakes and mocked Chromium; it must never request a real microphone. Real recognition requires deliberate HUMAN operation. Deployed HTTPS Gate R4 remains `PENDING` until the matching deployed Frontend/Backend revision is verified in a secure context.

10. External Services

For Speaking Practice V1, section 9 and the approved browser-native exception govern: Frontend may use `window.SpeechRecognition`/`window.webkitSpeechRecognition` and browser `speechSynthesis`; ELVocab adds no managed speech provider integration. The generic provider pattern below applies only to separately approved future integrations.

Hệ thống có thể tích hợp external services cho các chức năng đã được phê duyệt, ví dụ:

Pronunciation audio
Speech recognition
Pronunciation evaluation
AI-assisted learning

Các external services khác chỉ được thêm khi có requirement rõ ràng và được developer phê duyệt.

External service integration SHOULD được đặt sau một abstraction/service layer khi điều đó mang lại lợi ích thực tế.

Ví dụ:

Application
     ↓
PronunciationService
     ↓
External Provider

Business logic không nên phụ thuộc trực tiếp vào implementation cụ thể của một external provider nếu abstraction giúp dễ thay thế hoặc kiểm thử.

Nếu thay đổi provider, phần lớn application logic SHOULD không cần thay đổi.

AI features chỉ được triển khai trong phạm vi đã được xác định trong PROJECT_OVERVIEW.md hoặc được developer phê duyệt bổ sung.

AI là optional, không phải dependency bắt buộc của hệ thống.

11. Spaced Repetition Architecture

This section describes a future architecture direction. Flashcard / Learning V1 does not create `SpacedRepetitionService`, calculate a schedule, populate due-review fields or expose Words to Review. Any future SRS algorithm requires its own approved workflow.

Spaced Repetition là một business feature quan trọng của hệ thống.

Logic Spaced Repetition SHOULD được tách thành service riêng:

SpacedRepetitionService

Service này chịu trách nhiệm:

Đánh giá kết quả học.
Xác định trạng thái ghi nhớ.
Tính toán thời điểm ôn tập tiếp theo.
Cập nhật learning progress.

Thuật toán cụ thể sẽ được xác định trong tài liệu thiết kế/PLAN khi implementation được bắt đầu.

AI Agent MUST NOT tự ý thay đổi thuật toán hoặc thêm thuật toán mới nếu chưa được developer phê duyệt.

Không tạo thêm database table chỉ để lưu các thông số trung gian của thuật toán nếu DATABASE.md chưa yêu cầu.

12. Learning Progress Architecture

### 12.1 Flashcard / Learning V1 Active Architecture

Flashcard / Learning V1 uses the existing layered REST composition:

```text
USER learning route
  -> existing authentication and USER role authorization
  -> learning controller
  -> learning service
  -> learning repository
  -> Prisma -> PostgreSQL
```

The backend authorizes a public System Set or current-USER-owned private Set, returns Items in explicit position order with complete Vocabulary → Meaning → Example card content, and projects only that USER's progress. Every meaningful event revalidates current Set membership inside the transaction. The backend alone maps outcomes, owns timestamps/counters/revisions and enforces optimistic concurrency.

`LEARNING_PROGRESS` remains identified by `(user_id, vocabulary_id)`, independent of Set, Set Item, Topic or Meaning. The original Flashcard/SRS architecture used only transient run state and `last_event_id` immediate retry. Streak V1 adds a narrower persistent Backend session boundary for qualifying NORMAL/SRS/Quiz groups: durable identity, immutable snapshot, evidence/receipt, lifecycle, expiry and completion. These records are qualification/replay proof, not a general activity-history or analytics ledger.

The frontend route reuses `ProtectedRoute`, `UserRoute` and `AuthenticatedShell`. It owns a namespaced same-tab run state in `sessionStorage`, reconciles it with fresh server payloads and clears only that namespace on logout/session invalidation. Auth internals do not know Flashcard storage keys, and the frontend never becomes authoritative for durable progress.

Frontend Learning Session V1 still standardizes transient same-tab recovery across `NORMAL_FLASHCARD`, `SRS_FLASHCARD`, `MULTIPLE_CHOICE_QUIZ` and `SPEAKING_PRACTICE`. Records are versioned and isolated by authenticated USER, Set and stable mode. The dependency-free adapter writes to `sessionStorage` with an in-memory fallback; malformed/wrong-identity state fails closed, and logout/session invalidation clears only ELVocab-owned namespaces. This state is never authoritative for Streak: NORMAL/SRS/Quiz reconcile with the Backend session, while Speaking remains entirely outside qualifying persistence.

The active qualifying path follows the existing layered architecture:

```text
authenticated USER route
  -> Learning/Quiz controller
  -> service transaction
  -> Learning Session + Progress/XP (when applicable) + Streak repositories
  -> Prisma -> PostgreSQL
```

The Backend alone owns session timestamps, seven-day expiry, immutable 1–10-item snapshot, accepted evidence and completion. Terminal SRS/Quiz transactions atomically couple their existing Progress/XP effects with receipt/evidence, session completion and same-day Streak insertion; NORMAL couples reveal/completion evidence and Streak insertion but makes no Progress/XP mutation. `STREAK_DAY` stores qualifying `Asia/Ho_Chi_Minh` dates, while `current_streak` is projected on read. The unique USER/date boundary deduplicates concurrent same-day completions.

NORMAL, Quiz and Speaking use immutable ordered exact-ID snapshots split into fixed batches of at most 10. Reconciliation intersects those original batches with fresh authorized membership, excludes additions and removes missing IDs without refill, substitution or reordering. SRS instead takes at most the first 10 distinct cards only after the existing Backend eligibility/order calculation. Client restoration and storage fallback never submit or replay a Quiz answer or SRS rating.

Speaking session persistence is positional only. Transcript alternatives, confidence, recognition result, audio, attempt state and pronunciation score remain transient in memory and are never serialized. Quiz bounded reads reuse the authorized Learning `NORMAL` response as a membership manifest, but the Quiz Backend independently authorizes every submitted ID and constructs the requested batch atomically; the existing answer transaction remains authoritative.

A mandatory HUMAN UI/UX checkpoint separates frontend service/route/run-state foundation from final Flashcard UI implementation. No SRS service/algorithm, Words to Review, Quiz, XP/gamification, Dashboard, Pronunciation Practice, Community or AI is part of this V1 architecture.

### 12.2 Learning Progress View V1 Read Extension

Learning Progress View V1 reuses the same authenticated USER Learning pipeline and existing `LEARNING_PROGRESS` → `VOCABULARY` relations. `GET /api/learning/progress` adds a read-only repository/service/controller route that constrains every summary, count and page query by the session-derived `user_id`.

The backend reads the summary, optionally status-filtered total and ordered page in one repeatable-read snapshot, with effective statuses evaluated at a single instant. The default covers the learner's full persisted Progress history. The Learning Progress page opts into `scope=library`, which applies the same membership-existence predicate to all three queries. Each Vocabulary ID qualifies through any public Set, including temporarily CEFR-locked Sets, or any private Set owned by the learner. The summary covers all effective statuses within the selected scope. These reads preserve historical Progress and keep Review Center eligibility independent.

The frontend adds `/my/learning-progress` beneath the existing `ProtectedRoute`, `AuthenticatedShell` and `UserRoute`, with a USER-only navigation entry. A HUMAN UI/UX checkpoint must be approved after service/route foundation and before production page implementation. Dashboard, Flashcard Focus Mode and existing Learning event/run-state architecture remain unchanged.

No Prisma model, migration, cached aggregate, new role, external service or dependency is introduced by this read extension.

Learning progress được quản lý theo từng user và vocabulary.

Conceptual flow:

User

  ↓

Vocabulary

  ↓

Learning Progress

  ↓

Spaced Repetition

  ↓

Next Review

Learning progress có thể được cập nhật thông qua:

Flashcard learning
Quiz
Pronunciation practice
Other approved learning activities

Mỗi activity phải được xử lý thông qua business logic của Backend.

LEARNING_PROGRESS là trạng thái học tập hiện tại của user đối với vocabulary.

V1 không yêu cầu một bảng LEARNING_HISTORY riêng.

13. Gamification Architecture

Các tính năng:

XP
Level
Streak
Achievement

nên được thiết kế thành các domain/service riêng biệt nhưng có thể phối hợp với nhau.

Ví dụ:

Learning Activity
      │
      ├── XP Logic
      │
      ├── Streak Service
      │
      └── Achievement Service

Level được quản lý dựa trên XP theo business rules của hệ thống.

Trong v1:

USER.total_xp lưu tổng XP.
Level được xác định dựa trên USER.total_xp theo business rules của hệ thống.
`STREAK_DAY` lưu một ngày qualifying bền vững cho mỗi USER/application day. Backend project current Streak từ các row này; V1 không lưu longest-Streak aggregate.
USER_ACHIEVEMENT lưu achievement mà user đã đạt.

V1 không yêu cầu XP transaction/history table.

Không nên đặt toàn bộ logic XP, Level, Streak và Achievement vào một service duy nhất nếu làm tăng coupling.

14. Vocabulary Set Architecture — Generic Future Draft (superseded for V1)

Vocabulary Set là một domain riêng và có quan hệ với Vocabulary.

Cấu trúc:

Vocabulary Set

      ↓

Vocabulary Set Items

      ↓

Vocabulary

Hệ thống có hai nguồn vocabulary set:

ADMIN

  ↓

System Vocabulary Set

  ↓

Public

và:

USER

  ↓

Private Vocabulary Set

Business rules:

Vocabulary Set do Admin tạo là public.
Tất cả user có thể xem và học system vocabulary set.
Vocabulary Set do User tạo là private mặc định.
User chỉ có thể xem, học, chỉnh sửa và xóa vocabulary set của chính mình.
User không được trực tiếp chuyển vocabulary set của mình thành public.
User có thể chia sẻ vocabulary set của mình thông qua Community.
User khác có thể copy vocabulary set được chia sẻ thành một vocabulary set mới thuộc quyền sở hữu của họ.
Vocabulary set được copy trở thành một set riêng của user mới và mặc định là private.
User nhận bản copy không có quyền chỉnh sửa vocabulary set gốc.

Backend MUST thực thi các business rules trên.

Frontend không được tự quyết định quyền sở hữu hoặc visibility của vocabulary set.

Flow copy:

User A

  ↓

Private Vocabulary Set

  ↓

Share via Community

  ↓

User B views Community Post

  ↓

Copy Vocabulary Set

  ↓

Backend Transaction

  ↓

Create NEW Vocabulary Set

(owner_id = User B)

  ↓

Copy Vocabulary Set Items

  ↓

User B owns the new set

Set gốc của User A không bị thay đổi.

V1 không yêu cầu download/copy history table.

### 14.0.1 Personal Vocabulary V1 — Implemented Architecture

The completed Personal Vocabulary V1 implementation extends the existing aggregate and layers:

- Nullable Vocabulary owner distinguishes canonical (`NULL`) from USER-private (session USER ID); no parallel Vocabulary aggregate is introduced.
- ADMIN Vocabulary repository/service paths become canonical-scoped.
- USER-private detail/update paths reuse aggregate validation/persistence but predicate by exact ID plus session owner.
- Set service/repository remains authoritative for Set kind, ownership, exact-ID reference validation, ordering and copy.
- The editor-contained picker returns canonical plus own-private data for USER and canonical-only data for ADMIN.
- Learning, Quiz and Progress preserve exact-ID traversal and must not add word-based re-resolution.

The implemented create-private-plus-add command follows Route -> Middleware -> Controller -> Service -> Repository -> Prisma. The service owns validation, ownership, server-authoritative fingerprint comparison and one transaction covering aggregate children, membership and scoped operation result. The repository locks the authorized private Set row before calculating the next append position, serializing concurrent appends without imposing headword uniqueness.

An opaque client-generated `operation_id` identifies one intentional command. Backend canonicalizes accepted authoritative request data and computes the fingerprint. Equivalent retry returns the original result; different input under the same key conflicts; a new key permits intentional identical content. This is not an event-driven system, queue, cache or generic idempotency platform.

Critical ownership, canonical-only System Set behavior and concealment remain backend-enforced. Frontend remains Page -> Component/State -> Service -> API. The service layer preserves picker identities/source context, exposes exact-ID private GET/PATCH and sanitizes create/update payloads. A small in-memory action coordinator generates one browser UUID per intentional create, retains it for retry and shares the in-flight Promise for rapid duplicate submission; it does not persist operation IDs or read the HttpOnly session cookie. The existing Set editor owns complete create/reuse/edit/remove orchestration; no standalone private Vocabulary application is introduced. No new role, framework, microservice or external service is introduced. Database-dependent verification remains limited to the guarded dedicated TEST DB path. Personal Vocabulary V1 is `DONE — HUMAN APPROVED`; integration into `dev` has not yet occurred.

### 14.1 Vocabulary Set V1 Active Architecture

Vocabulary Set V1 uses the existing REST composition without a new framework or role model:

```text
public/User/ADMIN Set route
  -> existing authentication and ADMIN middleware where required
  -> Set controller -> Set service -> Set repository -> Prisma -> PostgreSQL
```

The materialized data path is `TOPIC -> public VOCABULARY_SET -> VOCABULARY_SET_ITEM -> VOCABULARY`; private Personal Sets use the same aggregate but may have no Topic. `is_public`, not `owner_id`, is the existing Set-kind discriminator: the database and service require Topic for public System Sets, while USER writes reject Topic and create topicless private Sets. The Set service owns owner/private/System visibility checks, aggregate Item replacement/reordering, System copy and save-time Vocabulary validation. Set Items reference Vocabulary only; Meaning/Example/CEFR data is not selected for Set editor picker results.

Public System discovery/detail routes are separate from completed Topic metadata responses. USER My Sets and ADMIN System management reuse the existing `ProtectedRoute`, `AdminRoute`, `AuthenticatedShell`, session state and role middleware. The only USER-facing Vocabulary access is the authenticated, bounded Set-editor picker; it is not a standalone catalog or detail module.

Transactions are required for aggregate Item replacement/reorder and System copy. A System copy becomes an independent topicless Personal Set. Database cascade is limited to Set-owned Items; every non-null Topic-to-Set reference and Vocabulary-to-Item reference uses `RESTRICT`. Learning exposes a stable nullable Topic summary and Quiz remains Set/membership-scoped. Community sharing, SRS, XP, Streak, Pronunciation Practice and AI remained outside this historical Vocabulary Set contract revision; their later approved workstreams do not alter that milestone's scope.

### 14.1.1 Set metadata and cover-storage boundary

`VOCABULARY_SET` carries nullable Set-level CEFR and cover metadata. PostgreSQL stores only `cefr_level`, `cover_image_url`, and the internal `cover_storage_key`; uploaded image bytes live in one public-read Supabase Storage bucket. All writes, copies, exact deletes and Set-scoped cleanup are backend-only through the Set service and storage adapter. The frontend receives only the display URL and never receives Supabase credentials or managed keys.

Managed keys are generated as `<environment-namespace>/vocabulary-sets/<set-id>/<unique-object>.webp` with `upsert: false`. The storage adapter rejects foreign namespaces and cross-Set keys. A bounded backend image processor validates JPEG/PNG/WebP signatures and dimensions before emitting the optimized WebP. Mutation orchestration owns compensation: a new uncommitted object is removed on database failure, replacement/removal exposes a scoped retry signal if stale-object cleanup fails, and Set deletion does not remove database state when managed cleanup fails.

### 14.2 Discovery V1 Client Composition

Discovery V1 keeps the existing backend/API/data architecture. The `/topics` frontend first reads `GET /api/topics`, then starts the required `GET /api/topics/:topicId/vocabulary-sets` reads concurrently and publishes only after every request succeeds. For `T` Topics the catalog request model remains `1 + T`; no sequential Topic waterfall, global catalog endpoint, schema change, server-side search or server-side pagination is introduced. The measured current-dataset composition was HUMAN accepted for V1.

After complete readiness, frontend presentation state applies name/description search, exact single-Topic filtering and nine-item client-side pagination in that order. Featured visual previews are excluded from page size. Filter/page changes do not access the backend. The adaptive route boundary retains public Guest access and uses the existing `AuthenticatedShell` for USER/ADMIN; ADMIN remains browse-only. Copy, public visibility, Learning and Quiz authorization remain backend-authoritative.

The visual featured section has no dedicated ranking contract and uses the first three complete-catalog Sets in source order. Discovery filters use persisted nullable Set CEFR, and cards render persisted cover URLs with deterministic fallbacks for absent or failed images. Current-session saved feedback is a best-effort frontend hint that may survive a same-tab reload; the API does not expose authoritative fresh-session/account source-copy recognition.

15. Community Architecture

Community là một domain riêng.

Phạm vi v1 tập trung vào:

Community

├── Posts
├── Comments
└── Vocabulary Set Sharing

Community Post có thể:

Là một bài viết/thảo luận thông thường.
Hoặc tham chiếu tới một Vocabulary Set để chia sẻ set đó.

COMMUNITY_POST.vocabulary_set_id là nullable.

Conceptual flow:

User

  ↓

Create Community Post

  ↓

Optional Vocabulary Set Reference

  ↓

Other Users View Post

  ↓

Copy Vocabulary Set

Community functionality MUST NOT làm thay đổi các business rules cốt lõi của vocabulary learning nếu không cần thiết.

Việc chia sẻ vocabulary set phải tuân thủ ownership rules được định nghĩa trong PROJECT_OVERVIEW.md và DATABASE.md.

V1 không yêu cầu các community interaction entities như:

Like
Reaction
Follow
Friend
Private Message

trừ khi developer phê duyệt bổ sung.

Admin có quyền quản lý/moderate community theo phạm vi được định nghĩa trong PROJECT_OVERVIEW.md.

16. Admin Architecture

Admin functionality được xây dựng như một phần riêng của hệ thống.

Admin có thể quản lý các domain được hệ thống cho phép:

Admin

├── Users
├── Vocabulary
├── Vocabulary Sets
├── Community
└── System Data

Admin API MUST được bảo vệ bằng:

Authentication

      +

Role-based Authorization

Không được chỉ ẩn Admin UI ở frontend mà bỏ qua authorization ở Backend.

Admin có thể quản lý nội dung hệ thống nhưng không được làm thay đổi business data của user ngoài phạm vi được quy định.

### 16.1 Admin UI V2 read-only User Management

`GET /api/admin/users` and `GET /api/admin/users/:userId` use the existing Backend layering:

```text
ADMIN request
  -> authentication middleware
  -> ADMIN role authorization middleware
  -> Admin User route/controller
  -> Admin User service
  -> Admin User repository
  -> Prisma
```

The list validates supported scalar search, role and pagination parameters, then performs database-side `count` plus the bounded page read with stable `created_at DESC, id DESC` ordering. List and detail repositories use explicit safe field selections; password hashes, tokens, sessions, private Vocabulary, learning Progress, XP and other unrelated learner data are never selected. The surface is read-only and defines no Admin User mutation route.

For each list request, the service captures one evaluation instant and selects Streak dates in one additional batch query limited to USER IDs on the current page. ADMIN rows do not participate in the Streak query and receive `current_streak: null`. USER rows reuse the authoritative Streak domain projection, including `Asia/Ho_Chi_Minh` today/yesterday semantics, and receive a non-negative integer. This preserves one `count`/page transaction plus one optional batch lookup, avoids per-user N+1 queries and never exposes raw Streak history.

Streak aggregation follows HD-02: a batch/projection failure fails the complete Admin User list request. The service does not return a partially enriched page and does not coerce unavailable aggregation data to zero. Reading all retained qualifying dates avoids an arbitrary correctness cutoff, but history volume remains documented technical debt for large real datasets.

17. Error Handling

Backend sử dụng centralized error handling.

Application errors SHOULD được phân loại phù hợp, ví dụ:

400 Bad Request
401 Unauthorized
403 Forbidden
404 Not Found
409 Conflict
422 Unprocessable Entity
500 Internal Server Error

Không nhất thiết mọi lỗi phải sử dụng tất cả các status code trên.

Error response SHOULD có cấu trúc nhất quán.

Không expose:

Database credentials
Internal stack traces
Sensitive system information
Secrets

cho client trong production.

18. Validation

Validation được thực hiện ở nhiều layer khi cần.

Frontend

   ↓

Backend Validation

   ↓

Business Logic

   ↓

Database Constraints

Frontend validation phục vụ UX.

Backend validation là bắt buộc đối với dữ liệu từ client.

Database constraints bảo vệ data integrity.

Không được tin tưởng dữ liệu chỉ vì frontend đã validate.

Các business rules quan trọng như:

Ownership
Role
Vocabulary Set visibility
Quiz correctness
Learning progress
XP
Streak

MUST được kiểm tra tại Backend.

19. Security Principles

Hệ thống MUST tuân thủ các nguyên tắc:

Không commit secrets vào Git.
Sử dụng environment variables cho sensitive configuration.
Không expose database credentials.
Authentication phải được xử lý tại Backend.
Authorization phải được kiểm tra tại Backend.
Validate tất cả dữ liệu từ client.
Không trust client-side role information.
Không expose sensitive error information.
Không lưu password dạng plaintext.
Sử dụng HTTPS trong production.

Các external API key hoặc credentials cũng MUST được quản lý bằng environment variables.

20. Environment Configuration

Các environment-specific configuration phải được quản lý bằng environment variables.

Ví dụ:

NODE_ENV

PORT

DATABASE_URL

AUTH_SECRET

API_URL

Sensitive values MUST NOT được commit vào repository.

Repository SHOULD cung cấp:

.env.example

để mô tả các biến môi trường cần thiết mà không chứa giá trị secret thực tế.

Production environment variables phải được cấu hình tại nền tảng deployment tương ứng.

### Vocabulary Set cover environment contract

Vocabulary Set managed covers require backend-only `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_VOCABULARY_SET_COVERS_BUCKET`, and `SUPABASE_STORAGE_NAMESPACE`. The bucket is public-read; write/delete remains service-role-only. There is no private/signed URL mode, frontend Supabase credential, or local-filesystem fallback.

TEST uses only `TEST_SUPABASE_URL`, `TEST_SUPABASE_SERVICE_ROLE_KEY`, `TEST_SUPABASE_VOCABULARY_SET_COVERS_BUCKET`, and `TEST_SUPABASE_STORAGE_NAMESPACE`. All four are required, bucket and namespace must be TEST-identifiable, and the guard rejects missing/blank values or equality with ordinary Storage configuration before provider client creation. TEST never falls back to ordinary variables and cleanup is limited to exact run-owned keys/prefixes; no bucket-wide sweep is allowed.

21. Deployment Architecture

Production deployment uses two Vercel projects from the same Git repository:

                         Internet
                            │
               Vercel Frontend project
                    React + Vite
                            │
             same-origin `/api/**` rewrite
                            │
                Vercel Backend project
                    Node + Express
                            │
                          HTTPS
                            │
                   Supabase PostgreSQL

Deployment responsibilities:

Vercel

Frontend hosting and same-origin `/api/**` edge routing; Backend Express Function hosting in a separate project.

Supabase

Managed PostgreSQL database.

SEC-01 login abuse protection uses PostgreSQL shared state and transaction-scoped advisory locking, so thresholds remain consistent across Backend instances and concurrent requests. Identifier and source keys are HMAC-SHA-256 values produced with the backend-only `LOGIN_ABUSE_HMAC_SECRET` (minimum 32 characters). `LOGIN_ABUSE_PROXY_MODE=direct` ignores forwarding headers and uses the socket peer. The selected two-project Vercel topology uses `vercel`, accepting one validated `X-Vercel-Forwarded-For` address from Vercel's overwrite-protected platform contract. A future proxy topology change requires a separately validated trust boundary and the matching explicit proxy mode.

GitHub / GitHub Actions

Source code repository và CI/CD automation.

Deployment configuration MUST sử dụng environment variables.

Production secrets MUST NOT được lưu trong source code.

The Frontend uses relative `/api/**` URLs. Its programmatic Vercel configuration reads the non-secret `API_PROXY_TARGET` build-time variable, validates an absolute HTTPS origin and emits the API rewrite before the SPA fallback. There is no committed Backend hostname and no implicit dev or Production fallback. A missing, blank or invalid target fails the Frontend deployment configuration.

`API_PROXY_TARGET` is environment-scoped in the Frontend Vercel project. Production points to the approved stable Production Backend origin. Preview values are Git-branch-specific and point only to a matching Backend branch alias; a generic Preview value is prohibited because it would allow unknown feature branches to route to another environment. Branch-to-Backend authorization remains a deployment-setting invariant and must be verified before redeployment.

The browser remains on the Frontend origin, so host-only `HttpOnly`, `Secure` and `SameSite=Lax` session-cookie behavior is preserved and credentialed application CORS is not required. Direct browser calls to the Backend project are unsupported. Vercel Deployment Protection remains enabled for Preview deployments; protected runtime verification requires an authorized same-team Vercel session or a separately approved automation mechanism.

Local Vite development remains independent: `/api/**` is proxied to `API_PROXY_TARGET` when explicitly supplied, otherwise to `http://localhost:5000`. Local development does not require Production credentials or a deployed Backend.

### Google Authentication extension (HD-25–HD-32)

Google Login extends rather than replaces the custom Authentication architecture.
The Login/Register page renders the official Google Identity Services button in
popup mode. Its JavaScript callback forwards only the Google ID credential to the
same-origin Express API. The Backend verifies signature, issuer, environment-bound
audience, expiry, nonce, `sub`, verified email and required claims using
`google-auth-library`; frontend identity or role claims are never authoritative.

Before GIS initialization, the browser requests a five-minute challenge. The
Backend returns a cryptographically random nonce and binds it to an HttpOnly
cookie; PostgreSQL stores only SHA-256 hashes. Challenge consumption is an atomic
conditional write inside the same transaction as identity resolution, USER
creation and existing opaque-session issuance. Consumed, expired, mismatched and
concurrent replay attempts cannot issue a session. No Google credential, access
token or refresh token is persisted.

`AUTH_IDENTITY` maps stable Google `sub` values to existing USER IDs. New Google
accounts are USER-only and have no password hash. Matching email alone never
links accounts; account linking and Google ADMIN login are deferred. Existing
`AUTH_SESSION`, host-only HttpOnly cookie, `/me`, Logout and role middleware remain
authoritative. Local/TEST and Production use separate Web OAuth clients. Runtime
contracts are public `VITE_GOOGLE_CLIENT_ID`, backend `GOOGLE_CLIENT_ID`, and exact
comma-separated `GOOGLE_AUTH_ALLOWED_ORIGINS`; no client secret is used.
Challenge issuance reuses the trusted-source HMAC and PostgreSQL advisory-lock
primitive, with a bounded ten-per-minute source limit. The limit remains shared
across serverless instances and follows the configured proxy trust boundary.

HD-33 records a bounded exception for the four equivalent UTC-default catalog
representations and one PostgreSQL-truncated SRS index name identified by Prompt
312-R; it does not disable general drift detection. HD-34 requires the pending
Google migration to be explicitly transactional. HD-35 keeps disposable
success/rollback rehearsal as a mandatory gate before guarded TEST deployment.

Deployment architecture được xem là baseline và không được tự ý thay đổi.

### 21.1 CI Foundation Boundary

CI Foundation V1 uses GitHub Actions only for repository verification. It targets pull requests to `dev`, pushes to `dev` and optional maintainer dispatch. Node.js 22 is the approved CI runtime baseline.

Secret-free frontend quality, backend unit and mocked browser-smoke checks are separated from guarded database and real-stack integration checks. Database-dependent CI requires a human-confirmed PostgreSQL TEST database used exclusively by this repository's CI. It MUST NOT use Main, Preview, Production, development or developer-shared/manual TEST databases.

All database-dependent automation MUST preserve `configureTestEnvironment()` as the fail-closed identity boundary. Committed migrations may be applied only through the guarded test preparation path. Destructive backend and browser verification sharing one database MUST run serially as one workflow lifecycle with cancellation disabled.

Fork pull requests MUST NOT receive repository database secrets. Workflow failures, skipped secret-dependent checks and approved TODO evidence MUST remain distinguishable. Playwright failure artifacts MUST exclude environment files, credentials, database URLs, cookies and session values.

CI Foundation V1 does not include CD, automatic deployment, production migrations, Docker/service containers or deployment-provider restructuring. The detailed operational contract is recorded in `docs/CI.md`.

22. Development Environment

Local development SHOULD có kiến trúc tương tự production:

React Frontend

      ↓

Node + Express Backend

      ↓

PostgreSQL

Database local có thể sử dụng:

PostgreSQL local
PostgreSQL thông qua Docker

tùy development setup.

Local environment MUST NOT yêu cầu production credentials.

Local development SHOULD có thể chạy độc lập với production services ngoại trừ các external service integration cần thiết cho development.

23. Testing Architecture

Testing phải được thực hiện ở các layer phù hợp.

Expected testing levels:

Unit Test

    ↓

Integration Test

    ↓

API Test

    ↓

Frontend Test

    ↓

E2E Test when valuable

Không nhất thiết mọi feature phải có đầy đủ tất cả các loại test.

E2E chỉ nên được sử dụng khi mang lại giá trị rõ ràng cho feature hoặc user flow quan trọng.

Test scope phải phù hợp với độ quan trọng và độ phức tạp của feature.

Các business logic quan trọng SHOULD có automated tests, đặc biệt:

Authentication
Authorization
Quiz evaluation
Learning progress
Spaced Repetition
Streak
XP
Achievement
Vocabulary Set ownership
Vocabulary Set copy rules
24. Code Organization Principles

Code SHOULD tuân thủ:

Separation of concerns
Single responsibility
Reusability
Maintainability
Testability
Clear naming
Consistent project structure

Avoid:

Giant components
Giant controllers
Giant services
Duplicated business logic
Direct database access from UI
Business logic inside route definitions
Unnecessary abstractions
Premature optimization

Không tạo abstraction chỉ vì "best practice" nếu abstraction đó không giải quyết một vấn đề thực tế.

Ưu tiên code dễ đọc và dễ bảo trì hơn code quá phức tạp.

25. Dependency Principles

Dependencies SHOULD flow theo hướng:

Presentation

     ↓

Application / Service

     ↓

Data Access

     ↓

Infrastructure

Higher-level business logic SHOULD NOT tightly depend on specific infrastructure implementations khi việc tách abstraction mang lại giá trị thực tế.

External services SHOULD được cô lập sau services/adapters khi phù hợp.

Dependency injection hoặc abstraction chỉ nên được sử dụng khi mang lại lợi ích thực tế cho:

Testability
Replaceability
Reduced coupling

Không over-engineer dependency architecture.

26. Architecture Change Rules

AI Agent MUST NOT tự ý:

Thay đổi database engine.
Thay đổi frontend framework.
Thay đổi backend framework.
Thay đổi deployment architecture.
Thay đổi authentication architecture.
Thay đổi API architecture.
Thay đổi layered architecture.
Thêm infrastructure không cần thiết.
Thêm external service mới.
Thêm database entity mới cho feature chưa được phê duyệt.
Thêm quiz type mới.
Biến Pronunciation thành quiz type.
Thay đổi ownership/visibility rules của Vocabulary Set.
Thêm AI dependency bắt buộc cho hệ thống.

Nếu implementation thực tế cho thấy architecture hiện tại không phù hợp, Agent phải:

Giải thích vấn đề.
Đề xuất phương án.
Nêu trade-off.
Chờ developer approval.
Chỉ thay đổi sau khi được phê duyệt.
27. Documentation Consistency

Các tài liệu kỹ thuật phải được giữ nhất quán với implementation.

Khi thay đổi architecture, các tài liệu liên quan phải được xem xét và cập nhật, bao gồm khi phù hợp:

ARCHITECTURE.md

DATABASE.md

API_SPEC.md

UI_UX_SPEC.md

FEATURE_STATUS.md

Không được để source code và documentation cố tình tồn tại ở trạng thái mâu thuẫn mà không ghi nhận.

Nếu phát hiện documentation đã lỗi thời:

Báo rõ phần không còn chính xác.
Xác định tài liệu nào bị ảnh hưởng.
Đề xuất cập nhật.
Chỉ cập nhật theo workflow phù hợp.
28. Core Architectural Principle

Hệ thống ưu tiên:

Simple

   ↓

Clear

   ↓

Maintainable

   ↓

Testable

   ↓

Scalable when necessary

Không xây dựng architecture phức tạp chỉ để làm hệ thống trông "professional".

Mọi abstraction, library, service hoặc infrastructure mới phải có lý do kỹ thuật rõ ràng.

Đối với một feature mới, Agent SHOULD ưu tiên:

Existing Architecture

        ↓

Existing Pattern

        ↓

Simple Implementation

        ↓

Refactor when necessary

thay vì tạo một architecture mới cho từng feature.

Build what the project needs, not what the technology makes possible.

29. CEFR Learning Progress V2 Active Architecture

CEFR Learning Progress V2 remains inside the existing monolith and adds no service, scheduler, role, or external dependency. The authenticated flow remains `UI -> frontend API service -> authenticated USER route -> controller -> service -> repository/Prisma transaction -> PostgreSQL`. The Backend is authoritative for pass selection, evidence, readiness, completion, entitlement, activity authorization, SRS transitions, XP, and Streak.

The immutable ordered `CEFR_LEARNING_PASS_ITEM` snapshot is the canonical CEFR evidence projection. A first accepted qualifying event records one immutable credit tuple on the exact pass item. The two accepted paths are pass-linked `SET`/`NORMAL` `NORMAL_REVEALED` and pass-linked `SET`/`SRS` ratings (`AGAIN`, `HARD`, `GOOD`, or `EASY`). NORMAL reveal acceptance and SRS rating acceptance call the same internal learning-path credit operation inside their existing Prisma transaction. Conditional first-credit writes and event uniqueness deduplicate retries, repeated ratings, overlapping sessions, and cross-mode races.

Learning Sessions remain immutable batches of one to ten items. Pass readiness depends on first-credit coverage of every pass item, not on bounded-session completion. Session resolution remains independent: `AGAIN` credits the pass item but keeps the SRS item unresolved and requeued; NORMAL session completion and SRS session completion retain their existing Streak boundaries. Exact unresolved SRS sessions remain resumable until completion or expiry, while pass-level continuation selects only uncredited items. Explicit pass completion rechecks all evidence and remains the only operation that creates historical completion or advances monotonic A1–C1 entitlement.

Ordinary SET SRS, Review Center, GLOBAL SRS, Quiz, and Speaking do not have a CEFR pass association and cannot enter the credit path. Their existing batching, due eligibility, grading/recognition, Progress, XP, and Streak contracts remain separate. Completed Sets may start a fresh independent NORMAL study run without creating or mutating a CEFR pass. Private/copied Sets remain learnable under their existing ownership rules but never create CEFR progression evidence.

The frontend reconciles pass and session projections from the Backend. It offers NORMAL or CEFR-scoped SRS for an active pass, separates **Continue this SRS review session** from **Continue remaining CEFR items**, and treats client storage as presentation/retry state only. Dashboard Current Learning preserves the exact active pass action without presenting the V1 numeric fraction/bar; Next Suggestion remains an independent Backend projection and excludes the active pass Set.

The additive V2 migration extends pass items with the first-credit tuple, relaxes pass-linked sessions to `SET` plus `NORMAL`/`SRS`, and backfills only exact accepted V1 pass-linked NORMAL evidence. It cannot complete a pass or change entitlement. Guarded evidence is recorded in GitHub Actions runs [`43402432992`](https://github.com/Hau-2251220056/EngLish-Vocabulary/actions/runs/43402432992) (ephemeral PostgreSQL, 7/7 offline guards and 6/6 integration tests), [`43553259145`](https://github.com/Hau-2251220056/EngLish-Vocabulary/actions/runs/43553259145) (16/16 browser tests), and [`43678604817`](https://github.com/Hau-2251220056/EngLish-Vocabulary/actions/runs/43678604817) (focused mocked/browser and PostgreSQL acceptance gaps). The last run does not establish full real-stack Speaking backend coverage.
```

## Learner in-app notifications V1

The USER shell loads the inbox via the existing same-origin API proxy. The
backend projects legacy streak and vocabulary events from committed
`STREAK_DAY` and `LEARNING_PROGRESS` rows and reconciles a daily SRS
reminder. Notification writes stay outside learning transactions. No scheduled
job or external service is involved. Set `NOTIFICATIONS_ACTIVATED_AT` once to the
approved UTC rollout instant (ISO 8601 with `Z`). Missing, invalid or future
activation disables event generation while the inbox remains readable after
migration. Keep the instant fixed across deploys. The guarded local TEST cutoff
is `2026-11-27T00:00:00.000Z`. Production cutoff selection and configuration
remain release gates.

Streak interruptions become eligible at Vietnam midnight after one full missed
day, independently of the length of the previous run. Internal gaps remain
detectable after a new run starts. Streak milestones use the accepted day
timestamp at 3/7/14/30 days. Vocabulary milestones use existing `total_started`
semantics at 25/50/100/250/500/1000 distinct Progress identities. HD-50 excludes
every CEFR notification. Neither entitlement nor the learning path changes.

Refresh first reads legacy event sources and inserts any new legacy rows
idempotently outside the reminder transaction. The source query examines the
90-day window, 30 streak warm-up days, a contiguous qualified prefix when
needed, and up to the first 1,000 ranked Progress rows.

For requests with `X-ELVocab-Review-Due: 1`, a short read-committed
transaction takes a per-learner advisory lock, then
captures the evaluation instant and Vietnam day. It reads count candidates in
one statement using Review Center's Set eligibility and applies the same SRS
evaluator. It inserts a new daily row or updates only its payload. A failed
candidate read aborts reconciliation, leaving the existing reminder intact.
Legacy rows already inserted remain committed and are safe to retry. The
transaction has a 2-second acquisition bound and a 5-second execution bound.
Refresh reads the first page and unread count after commit. List and read
mutations use the same visibility predicate, including the opt-in,
current-day and unresolved checks for reminders. Legacy refresh stops after
legacy projection and reads its filtered first page. The client sends the
capability on all inbox operations, including every cursor request.

The shell keeps one in-memory cache per authenticated session, fresh for 60
seconds. Entering the learner header and opening stale content can trigger
refresh without polling. Successful non-replayed learning-session completion
and accepted non-replayed SRS ratings invalidate the cache through a
client-side signal. The next relevant refresh also checks the application day.
A refresh revalidates three-item pages through the prior tail, with a
32-page bound, and replaces the
list only after success. Operations serialize so stale responses cannot
overwrite a newer count within one session. Logout or account switch resets the
cache and aborts its pending operations.

Apply the additive `REVIEW_DUE` enum migration before deploying a backend
that writes it. First prepare and verify a compatible rollback revision from
the reviewed release candidate. In that revision alone, make the Notification
controller resolve reminder capability to false for every request. The
shared predicate then hides reminders from all inbox operations and refresh
skips reconciliation. Keep legacy projection, stored reminder rows and read
state, the additive enum, and both Progress scopes.

Record the reviewed source revision, the controller-only difference, and the
verified backend deployment ID. In authorized hosted TEST, check both
Progress scopes, both client types, retained reminder rows and timestamps,
and legacy projection and read actions before and after switching to the
rollback backend. The original baseline is outside the supported rollback
range after scoped frontend exposure or reminder writes.

Verify independent promotion controls before rollout. Promote the compatible
backend before the new Progress bundle, then promote the reminder writer
after checking the effective API rewrite and header forwarding. Production
release still requires hosted old-tab and new-tab checks, old lazy-loaded asset
availability, rollback rehearsal with retained rows, and the effective
refresh deadline on cold, warm and overlapping requests. Verify both AI
flags are off. Production AI activation remains blocked.

### AI Integration V1 extension

Under HD-79, Vocabulary Assistant is the sole V1 release target. The Set
Generator implementation is preserved and its release is **DEFERRED**.
Both backend flags are independent and default off. Production activation
remains **BLOCKED**.

Prompts 339–341 designed and implemented two `USER`-authenticated `/api/ai`
routes behind the existing frontend-to-Express proxy. The backend owns
credentials, feature gating, bounded input/output, validation, timeouts and
sanitized errors. It supports explicit non-Production mock injection via
`createApp` and a real Gemini adapter using native Node `fetch`. The real
adapter is available in guarded local TEST outside Vercel and fails closed
when required configuration or the approved manifest is missing or invalid.
Checkpoint 346 verified real Gemini in controlled TEST with Assistant enabled
and Generator disabled.

The manifest pins vocabulary and meaning IDs and a fingerprint of the
English word, POS, Vietnamese gloss and CEFR. With the real adapter, both
features check that fingerprint before dispatch. The Assistant sends only
the English word, POS and Vietnamese gloss as vocabulary data. CEFR remains
internal.

The generator projects a bounded, deterministic candidate list from canonical
vocabulary senses filtered by CEFR. The learner reviews an in-memory draft and
explicitly saves it via the existing private vocabulary set API. The assistant
reads trusted set or owned review context and the displayed meaning in a
bounded read-only transaction. Card results can expose an optional eligibility
boolean when the active provider permits the displayed sense. If that lookup fails, normal card data is
returned. Successful Assistant results are cached in frontend RAM without time-based
expiry, with a 32-entry bound per authenticated learning session. The cache is cleared
when the session ends or the account changes or logs out. Only AI-specific UI uses
these operations. The existing learning transactions and Storage remain outside
the integration. The integration requires no Prisma schema change, migration or
new tables and retains no AI history or persistent quota. In-memory limits are
best-effort per runtime instance. [Design and activation gates](plans/AI_INTEGRATION_V1_PLAN.md)
and [current verification and limitations](FEATURE_STATUS.md#ai-integration-v1-current-status).
