# DATABASE — English Vocabulary Learning Platform

> Tài liệu định nghĩa mô hình dữ liệu và nguyên tắc thiết kế Database của hệ thống.
>
> AI Agent phải đọc tài liệu này trước khi thiết kế Database Schema, Prisma Schema, Repository hoặc các API liên quan đến dữ liệu.
>
> Không được tự ý thêm, xóa hoặc thay đổi entity, relationship hoặc business rule quan trọng nếu chưa được người phát triển phê duyệt.

---

# 1. Database Overview

## 1.1. Database

Hệ thống sử dụng:

- Database Engine: PostgreSQL
- Database Hosting: Supabase
- ORM dự kiến: Prisma

Database được thiết kế theo hướng relational database vì hệ thống có nhiều mối quan hệ giữa:

- Người dùng.
- Topic.
- Từ vựng.
- Nghĩa của từ.
- Ví dụ.
- Vocabulary Set.
- Tiến độ học tập.
- Daily Goal.
- Quiz.
- Achievement.
- Streak.
- Community.

---

# 2. Nguyên tắc thiết kế

Database phải tuân thủ các nguyên tắc:

1. Dữ liệu có quan hệ rõ ràng phải được mô hình hóa bằng relationship.
2. Không lưu dữ liệu lặp lại nếu có thể chuẩn hóa hợp lý.
3. Business logic không được đưa trực tiếp vào Database nếu có thể xử lý ở Backend Service.
4. Backend là lớp duy nhất được phép xử lý nghiệp vụ và truy cập Database.
5. Frontend không được truy cập PostgreSQL/Supabase Database trực tiếp.
6. Foreign Key phải được sử dụng cho các quan hệ quan trọng.
7. Các bảng phải có Primary Key.
8. Các bảng cần tracking thời gian nên có `created_at` và/hoặc `updated_at`.
9. Không tạo bảng chỉ để phục vụ một trường hợp chưa có nhu cầu thực tế.
10. Ưu tiên thiết kế đơn giản, rõ ràng và dễ maintain.

Nguyên tắc chính:

> **Build what the project needs, not what the technology makes possible.**

---

# 3. Domain Model

Database được chia thành các nhóm chính:

```text
USER
│
├── AUTH_SESSION
│
├── Learning
│   ├── LEARNING_PROGRESS
│   ├── USER_DAILY_PROGRESS
│   ├── QUIZ_ATTEMPT (future/deferred; not materialized in Quiz V1)
│   ├── LEARNING_SESSION
│   ├── LEARNING_SESSION_ITEM
│   ├── LEARNING_SESSION_SRS_RECEIPT
│   └── STREAK_DAY
│
├── Gamification
│   ├── ACHIEVEMENT
│   └── USER_ACHIEVEMENT
│
├── Vocabulary
│   ├── TOPIC
│   ├── VOCABULARY
│   ├── VOCABULARY_MEANING
│   ├── VOCABULARY_EXAMPLE
│   ├── VOCABULARY_SET
│   └── VOCABULARY_SET_ITEM
│
└── Community
    ├── COMMUNITY_POST
    └── COMMUNITY_COMMENT
4. Entity List

Phiên bản đầu tiên của hệ thống dự kiến có các entity chính sau:

Entity	Mục đích
USER	Người dùng và Admin
AUTH_SESSION	Session xác thực phía server của User
TOPIC	Chủ đề từ vựng
VOCABULARY	Từ vựng
VOCABULARY_MEANING	Các nghĩa khác nhau của một từ
VOCABULARY_EXAMPLE	Ví dụ sử dụng từ
VOCABULARY_SET	Bộ từ vựng
VOCABULARY_SET_ITEM	Liên kết Vocabulary và Vocabulary Set
LEARNING_PROGRESS	Tiến độ học của user đối với từng từ
USER_DAILY_PROGRESS	Tiến độ XP và Daily Goal theo từng ngày
QUIZ_ATTEMPT	Deferred legacy concept; not materialized by Quiz V1
LEARNING_SESSION	Backend-owned qualifying session identity, snapshot and lifecycle
LEARNING_SESSION_ITEM	Immutable session item and accepted completion evidence
LEARNING_SESSION_SRS_RECEIPT	SRS session retry/idempotency receipt
STREAK_DAY	Một qualifying application day của USER
ACHIEVEMENT	Danh sách thành tích
USER_ACHIEVEMENT	Thành tích user đã đạt
COMMUNITY_POST	Bài đăng cộng đồng
COMMUNITY_COMMENT	Bình luận bài đăng
Không bắt buộc phải tạo riêng một bảng QUIZ ở giai đoạn đầu nếu quiz được sinh dựa trên Vocabulary và Quiz Type.

Chỉ tạo entity QUIZ riêng khi nghiệp vụ thực tế yêu cầu lưu các quiz cố định hoặc quiz session phức tạp.

5. USER
5.1. Mục đích

Lưu thông tin tài khoản người dùng và Admin.

Hệ thống chỉ có hai authenticated role:

USER
ADMIN

Guest là trạng thái chưa đăng nhập, không phải một role được lưu trong Database.

5.2. Dữ liệu dự kiến
USER

- id
- email
- password_hash
- display_name
- avatar_url
- role
- is_active
- total_xp
- daily_xp_goal
- created_at
- updated_at

### 5.2.1. USER Data Type & Constraint Contract

Các field của `USER` phải được materialize theo contract sau:

| Field           | Data Type    | Nullable | Default           | Constraint / Rule                |
| --------------- | ------------ | -------- | ----------------- | -------------------------------- |
| `id`            | UUID         | NOT NULL | Generated UUID    | Primary Key                      |
| `email`         | VARCHAR(255) | NOT NULL | None              | UNIQUE                           |
| `password_hash` | TEXT         | NOT NULL | None              | Không lưu plaintext password     |
| `display_name`  | VARCHAR(100) | NOT NULL | None              | Tên hiển thị của User            |
| `avatar_url`    | TEXT         | NULL     | NULL              | URL avatar, nếu có               |
| `role`          | Enum         | NOT NULL | `USER`            | Chỉ `USER` hoặc `ADMIN`          |
| `is_active`     | BOOLEAN      | NOT NULL | `true`            | Trạng thái tài khoản             |
| `total_xp`      | INTEGER      | NOT NULL | `0`               | Không âm                         |
| `daily_xp_goal` | INTEGER      | NOT NULL | `50`              | Giá trị hợp lệ từ `50` đến `200` |
| `created_at`    | TIMESTAMP    | NOT NULL | Current timestamp | Thời điểm tạo User               |
| `updated_at`    | TIMESTAMP    | NOT NULL | Current timestamp | Tự động cập nhật khi User thay đổi |

#### USER Role

Database chỉ cho phép hai authenticated role:

* `USER`
* `ADMIN`

`Guest` không được lưu trong `USER.role` vì Guest là trạng thái chưa xác thực.

#### USER ID

`USER.id` sử dụng UUID và là Primary Key.

Các Foreign Key tham chiếu tới `USER.id` phải sử dụng cùng kiểu dữ liệu UUID.

#### USER Email

`email` phải:

* NOT NULL.
* UNIQUE.
* Được normalize ở Backend trước khi lưu.
* Không phân biệt chữ hoa/chữ thường ở tầng business logic.

Database unique constraint phải bảo vệ uniqueness ở tầng persistence.

#### USER Password

`password_hash` chỉ lưu password hash được tạo bởi Backend.

Database không lưu plaintext password.

Cách hash và verify password được quy định trong Authentication Specification/Plan, không thuộc Database logic.

#### USER XP

`total_xp`:

* NOT NULL.
* Default `0`.
* INTEGER.
* Không được âm.
* Database constraint `USER_total_xp_non_negative` bảo vệ `total_xp >= 0`; migration chỉ thêm constraint sau read-only preflight và dừng mà không sửa dữ liệu nếu phát hiện balance âm.

Level không được lưu trong bảng `USER`.

Level được tính từ `total_xp` ở Backend Service.

#### USER Daily XP Goal

`daily_xp_goal`:

* NOT NULL.
* Default `50`.
* Giá trị hợp lệ trong khoảng `50` đến `200`.
* Việc thay đổi Daily XP Goal không reset `total_xp`.
* Business validation được thực hiện ở Backend.

#### USER Timestamps

`created_at` mặc định là current timestamp.

`updated_at` mặc định là current timestamp và tự động cập nhật khi record `USER` thay đổi.

Database có thể sử dụng constraint để bảo vệ miền giá trị nếu implementation cần và không làm thay đổi business rule đã được phê duyệt.

---


5.3. Role
USER
ADMIN
5.4. Quy tắc
Email phải unique.
Password phải được lưu dưới dạng hash.
Không lưu plaintext password.
role dùng để phân quyền Backend.
is_active xác định tài khoản có đang hoạt động hay không.
total_xp là tổng XP của user.
daily_xp_goal là mục tiêu XP mỗi ngày của user.
Level được tính dựa trên total_xp ở Backend Service.
Không lưu level trực tiếp trong Database ở phiên bản đầu.
5.5. Daily XP Goal

Mục tiêu mặc định:

50 XP / day

Khoảng giá trị được hỗ trợ ở phiên bản đầu:

50 - 200 XP / day

User có thể thay đổi Daily XP Goal trong Settings.

Thay đổi Daily Goal không reset XP đã đạt trong ngày.

5.6. AUTH_SESSION

### Mục đích

Lưu các authentication session phía server của User.

### Dữ liệu dự kiến

AUTH_SESSION

- id
- user_id
- session_identifier_hash
- created_at
- expires_at

### Relationship

USER 1 ─── N AUTH_SESSION

Một User có thể có nhiều authentication session đồng thời.

Mỗi AUTH_SESSION thuộc về đúng một User thông qua `user_id`.

### Quy tắc và constraint

- `session_identifier_hash` phải unique.
- Chỉ lưu SHA-256 hash của session identifier.
- Raw session token/identifier không được lưu trong Database.
- Session hết hiệu lực sau 7 ngày thông qua `expires_at`.
- Logout của current session sẽ xóa record AUTH_SESSION tương ứng.
- Không có logout-all-devices trong v1.
- Không thêm `revoked_at`, `last_used_at`, `ip_address`, `user_agent` hoặc `device_name`.
- Không triển khai session/device history.
### 5.6.1. AUTH_SESSION Data Type & Constraint Contract

Các field của `AUTH_SESSION` phải được materialize theo contract sau:

| Field                     | Data Type   | Nullable | Default           | Constraint / Rule              |
| ------------------------- | ----------- | -------- | ----------------- | ------------------------------ |
| `id`                      | UUID        | NOT NULL | Generated UUID    | Primary Key                    |
| `user_id`                 | UUID        | NOT NULL | None              | Foreign Key → `USER.id`        |
| `session_identifier_hash` | VARCHAR(64) | NOT NULL | None              | UNIQUE                         |
| `created_at`              | TIMESTAMP   | NOT NULL | Current timestamp | Thời điểm tạo session          |
| `expires_at`              | TIMESTAMP   | NOT NULL | None              | Thời điểm session hết hiệu lực |

#### AUTH_SESSION ID

`AUTH_SESSION.id` sử dụng UUID và là Primary Key.

`AUTH_SESSION.user_id` sử dụng UUID để reference `USER.id`.

#### Session Identifier Hash

`session_identifier_hash`:

* NOT NULL.
* UNIQUE.
* Lưu SHA-256 hash dưới dạng hexadecimal representation.
* Không lưu raw session token/identifier.
* Không lưu thêm session metadata ngoài các field được định nghĩa trong `AUTH_SESSION`.

Raw session token chỉ tồn tại trong runtime/cookie theo Authentication Specification.

### Google Authentication identities and challenges

`USER.password_hash` is nullable only for external-identity accounts. Existing
password users retain their current hashes. `AUTH_IDENTITY` stores one provider
identity per USER/provider and uniquely maps `(provider, provider_subject)`; the
Google subject is the stable identifier and `provider_email` is a verified
snapshot, not a linking key. Deleting a USER cascades only its owned identities.

`GOOGLE_AUTH_CHALLENGE` stores a unique SHA-256 nonce hash, browser-binding hash,
trusted-source key, issuance time, five-minute expiry, optional consumption time
and creation time. The raw nonce,
binding and Google credential are never stored. Atomic conditional consumption
requires matching hashes, `consumed_at IS NULL` and `expires_at > now`; the expiry
indexes support opportunistic cleanup and bounded source-rate queries. This table is transient security state and
does not change AUTH_SESSION semantics.

HD-33 accepts only four parser-representation differences for existing UTC
`created_at` defaults and the PostgreSQL-truncated SRS receipt index name; their
catalog semantics were verified equivalent and no database/schema alignment is
required. HD-34 requires the still-pending Google Authentication migration to
wrap its unchanged DDL in explicit `BEGIN`/`COMMIT`. HD-35 requires both success
and injected-failure rollback rehearsal on isolated disposable PostgreSQL before
that migration may be applied to TEST.

Prompt 312-R3 satisfied HD-35 on disposable PostgreSQL 17.6: both exact success
and injected pre-COMMIT failure behavior were independently catalog-verified and
all disposable resources were removed. This is PostgreSQL transaction evidence,
not Prisma failed-migration-history evidence. TEST deployment remains blocked
before apply because no valid fresh backup was produced and the TEST database
credential exposed by process diagnostics must be rotated.

Prompt 312-R4 verified local connectivity after HUMAN-reported credential
rotation and used a protected `PGPASSFILE` without credential-bearing process
arguments. The backup supervision path could not obtain a numeric `pg_dump` exit
code, so fail-closed cleanup removed the unvalidated archive. No migration or TEST
write followed; a fresh backup with a captured zero exit code and readable archive
remains mandatory.

Prompt 312-R5 superseded the fresh TEST-backup gate for this migration only via
HUMAN-approved HD-36. The accepted risk is limited to recoverable TEST data;
Production backup requirements remain unchanged. No backup, reset, restore or
reseed was performed. A repeatable-read, read-only baseline fingerprinted all 19
existing public application tables (4,201 rows). Prisma then applied
`20261126010000_add_google_authentication` exactly once and recorded it completed.
Post-apply catalog verification found both Google tables, nine indexes and 17
table constraints; all pre-existing table counts and content fingerprints were
unchanged. Bounded real-PostgreSQL authentication fixtures demonstrated one
successful nonce consumer and one rejected concurrent consumer before the test
runner outcome became unavailable. The exact synthetic graph was subsequently
removed (one session, identity and USER; two challenges), and final read-only
verification found zero fixture residue and unchanged pre-existing fingerprints.

Prompt 313 closed the remaining transaction-integrity evidence gap using the
actual Google authentication service and repositories against TEST. A
deterministic exception was injected after challenge consumption, USER creation,
identity creation and session creation but before transaction completion. The
exception was explicitly observed; no USER, AUTH_IDENTITY or AUTH_SESSION was
committed, and the challenge remained unconsumed. Exact fixture cleanup left zero
residue, while repeatable-read fingerprints of the pre-existing authentication
tables remained unchanged.

#### Session Expiration

`expires_at` là thời điểm session hết hiệu lực.

Session có lifetime 7 ngày theo Authentication Specification/Plan.

Backend chịu trách nhiệm tạo giá trị `expires_at` phù hợp khi tạo session.

Database không tự động xóa expired session bằng cron/job ở phiên bản đầu.

#### AUTH_SESSION Relationship

Relationship:

`USER 1 ─── N AUTH_SESSION`

Một User có thể có nhiều session đồng thời.

Mỗi `AUTH_SESSION.user_id` phải reference tới một `USER.id`.

Không sử dụng:

* `revoked_at`
* `last_used_at`
* `ip_address`
* `user_agent`
* `device_name`

trong phiên bản đầu.

Không tạo bảng session/device history riêng.

6. TOPIC
6.1. Mục đích

TOPIC dùng để phân loại nội dung học tập theo chủ đề.

Ví dụ:

Daily Life
Education
Travel
Food
Work
Technology
6.2. Topic V1 approved data contract
TOPIC

- id: UUID
- name: NOT NULL, maximum 100 characters
- description: nullable, maximum 500 characters
- created_at
- updated_at

`name` is trimmed/validated by the backend and has a PostgreSQL functional unique index on `LOWER(name)` for case-insensitive uniqueness. No additional normalized-name column or database extension is required.
6.3. Relationship

Topic được tổ chức theo:

TOPIC
   ↓
VOCABULARY_SET
   ↓
VOCABULARY

Topic V1 itself did not materialize a Vocabulary Set relationship or foreign key. Vocabulary Set V1 is the approved feature that materializes the required `TOPIC 1:N VOCABULARY_SET` relationship.

6.4. Quy tắc
Topic hệ thống do Admin quản lý.
User không tự ý tạo hoặc chỉnh sửa Topic hệ thống.
Không lưu trực tiếp `topic_id` trong VOCABULARY ở Topic V1.
Vocabulary Set V1 requires non-null `VOCABULARY_SET.topic_id` and `ON DELETE RESTRICT` / no cascade. Topic V1 must not be retroactively described as having created that relation, mock data or a relation-state test.
7. Vocabulary V1 Approved Data Contract

Vocabulary V1 is an ADMIN-managed aggregate only. It materializes:

```text
VOCABULARY
  -> VOCABULARY_MEANING
      -> VOCABULARY_EXAMPLE
```

`VOCABULARY.id`, `VOCABULARY_MEANING.id` and `VOCABULARY_EXAMPLE.id` are UUID primary keys. There is no direct Topic relationship and no Vocabulary Set/Set Item relation in V1.

### 7.1 VOCABULARY

- `word`: required, trimmed, non-empty `VARCHAR(100)`; display casing is preserved.
- `phonetic`: optional `VARCHAR(100)`.
- `pronunciation_url`: optional `VARCHAR(2048)` stored as model-pronunciation metadata only.
- `created_at`, `updated_at`.

The migration must create a PostgreSQL functional unique index on `LOWER(word)`. No normalized-word column, `difficulty_level`, CEFR field, part of speech or direct Topic foreign key belongs on `VOCABULARY`.

### 7.2 VOCABULARY_MEANING

- `vocabulary_id`: required UUID foreign key to `VOCABULARY.id`.
- `part_of_speech`: required trimmed non-empty `VARCHAR(50)` free-form string.
- `meaning_vi`: required trimmed non-empty `VARCHAR(500)`.
- `context`: optional `VARCHAR(500)`.
- `cefr_level`: nullable string/text, restricted by an explicit PostgreSQL `CHECK` to `A1`, `A2`, `B1`, `B2`, `C1`, `C2` or `NULL`.
- `created_at`, `updated_at`.

V1 must not introduce a PostgreSQL or Prisma CEFR enum. CEFR belongs only to Meaning.

### 7.3 VOCABULARY_EXAMPLE

- `meaning_id`: required UUID foreign key to `VOCABULARY_MEANING.id`.
- `example_en`: required trimmed non-empty `VARCHAR(1000)`.
- `example_vi`: optional `VARCHAR(1000)`.
- `created_at`.

`VOCABULARY 1:N VOCABULARY_MEANING` and `VOCABULARY_MEANING 1:N VOCABULARY_EXAMPLE`. Every Vocabulary has one or more Meanings; each Meaning has zero or more Examples. An Example belongs to Meaning, never directly to Vocabulary.

### 7.4 Aggregate Integrity and Deletion

Vocabulary is the V1 aggregate root. Create and nested update writes are atomic. A supplied Meaning collection is complete replacement data; stable child IDs must belong to the addressed aggregate, and omission from a supplied replacement collection intentionally deletes the omitted owned Meaning/Example.

Database cascade deletion is permitted only for owned Meaning/Example children when their Vocabulary aggregate is deleted. Vocabulary Set V1 materializes the first external Vocabulary reference: `VOCABULARY_SET_ITEM.vocabulary_id` uses `ON DELETE RESTRICT` / no cascade. Any later progress, quiz or other external reference must define its own approved foreign-key and delete policy.

### 7.5 Personal Vocabulary V1 — Implemented Data Contract

#### Status Boundary

TASK-PV-02 implemented the approved data/schema foundation, and TASK-PV-03 through TASK-PV-11 completed and verified its repository, service, API, UI and cross-feature use. Personal Vocabulary V1 is `DONE — HUMAN APPROVED`; integration into `dev` has not yet occurred.

The new forward migration `20260928000000_add_personal_vocabulary_foundation` adds ownership and the scoped operation record, and replaces global word uniqueness. Every historical migration remains immutable.

#### Vocabulary Ownership Foundation

- Nullable `VOCABULARY.owner_id -> USER.id` is present in Prisma and PostgreSQL.
- `owner_id IS NULL` identifies canonical Vocabulary.
- Non-null `owner_id` identifies private Vocabulary owned by exactly that USER.
- The owner foreign key uses `ON DELETE RESTRICT`; user removal must not cascade private learning identities, Set Items or Progress.
- All Vocabulary rows existing when the migration is introduced are interpreted as canonical because the current application has no USER-private Vocabulary creation path.

No separate scope enum is approved. Clients never choose authoritative owner or scope.

#### Word Indexes

- The former global functional uniqueness is replaced by `VOCABULARY_canonical_word_lower_key`, a unique partial functional index on `LOWER(word)` where `owner_id IS NULL`.
- This retains case-insensitive canonical uniqueness only.
- `VOCABULARY_private_owner_word_lower_idx` is a non-unique owner/private word-search index for future picker discovery.
- Do not create `UNIQUE(owner_id, normalized_word)`, an equivalent private uniqueness rule, or canonical/private collision blocking.
- Canonical and multiple same-owner/different-owner private rows may share spelling as independent IDs.

Word normalization/search supports discovery only. Exact `VOCABULARY.id` remains identity.

#### Create-Operation Persistence Foundation

`PRIVATE_VOCABULARY_CREATE_OPERATION` persists the narrow result of the implemented atomic “create private Vocabulary + add it to the current owned private Set” command. Its fields and relations provide:

- opaque client-generated UUID `operation_id` for one intentional action;
- server-derived owner and target private Set;
- resulting exact Vocabulary identity;
- server-computed request fingerprint over a deterministic canonicalized representation of authoritative target Set plus accepted normalized create payload;
- creation timestamp and approved owner/Set/Vocabulary relations.

The client cannot supply or control the authoritative fingerprint. Equivalent retry with the same operation ID returns the original result; materially different reuse conflicts; a different operation ID permits intentional identical/same-headword creation. No headword-based idempotency, generic event ledger or audit system is approved.

Prisma models ownership, operation fields, relations and ordinary indexes. Prisma schema syntax does not represent the required partial functional canonical uniqueness or functional private search index; the reviewed PostgreSQL migration SQL is authoritative for both invariants.

#### Preserved Exact-ID Constraints

- `UNIQUE(vocabulary_set_id, vocabulary_id)` continues to prevent only duplicate exact membership. Different same-spelling IDs may coexist in a private Set.
- `UNIQUE(vocabulary_set_id, position)` and positive contiguous ordering remain.
- `UNIQUE(user_id, vocabulary_id)` continues to define Learning Progress identity.
- System Sets may reference canonical Vocabulary only.
- Private Sets may reference canonical or private Vocabulary owned by that Set's owner.
- Cross-table Set/scope ownership is enforced by backend service/repository authorization; existing exact-ID FKs remain authoritative for referential integrity.

#### Migration and Rollback Safety

- The new forward migration adds ownership/operation structures and replaces the global word index without editing historical migrations.
- The existing global unique index guarantees pre-migration canonical rows are non-conflicting for creation of the canonical partial index.
- Migration verification is permitted only through the guarded dedicated TEST DB workflow. Main, Preview and Production databases are prohibited for tests; raw Prisma CLI bypass is prohibited.
- Rollback to the former global `LOWER(word)` uniqueness is unsafe after any duplicate-spelling private rows exist. Deployment planning must use backup/restore readiness and forward-fix/data-remediation rather than a blind down migration.

10. VOCABULARY_SET — Legacy Draft (superseded for V1)
10.1. Mục đích

Vocabulary Set là một tập hợp các từ vựng được sử dụng để tổ chức nội dung học tập.

Set có thể:

Do Admin tạo.
Do User tạo.
Được chia sẻ thông qua Community.
Được User khác sao chép về tài khoản cá nhân.
10.2. Dữ liệu dự kiến
VOCABULARY_SET

- id
- topic_id (future/deferred; nullability not decided)
- owner_id
- name
- description
- is_public
- created_at
- updated_at

Khi được phê duyệt trong future Vocabulary Set feature, `topic_id` sẽ tham chiếu tới TOPIC; Topic V1 không materialize field/FK này.

owner_id tham chiếu tới USER.

10.3. Ownership Rules
Admin-created Vocabulary Set

Vocabulary Set do Admin tạo là Public Set.

ADMIN
  ↓
PUBLIC VOCABULARY SET

User có thể:

Xem Set.
Học Set.
Sao chép Set.

User không có quyền:

Chỉnh sửa Set gốc.
Xóa Set gốc.
User-created Vocabulary Set

Vocabulary Set do User tạo là Private Set mặc định.

USER
  ↓
PRIVATE VOCABULARY SET

Owner có thể:

Xem.
Học.
Thêm Vocabulary.
Xóa Vocabulary.
Chỉnh sửa thông tin Set.
Xóa Set.

User không thể trực tiếp chuyển Set cá nhân thành Public Set.

Community Sharing

Nếu User muốn chia sẻ Set cá nhân:

USER VOCABULARY SET
        ↓
   COMMUNITY POST
        ↓
   OTHER USERS

Vocabulary Set gốc vẫn thuộc quyền sở hữu của User tạo ra.

Copy Vocabulary Set

User có thể sao chép:

Public Set của Admin.
Set được User khác chia sẻ thông qua Community.

Khi copy:

Original Vocabulary Set
        ↓
   Copy / Add to My Sets
        ↓
New Vocabulary Set

Hệ thống tạo một VOCABULARY_SET mới với:

owner_id = User thực hiện copy
is_public = false

Các VOCABULARY_SET_ITEM của Set gốc cũng được sao chép sang Set mới.

Bản sao là một Set độc lập.

User thực hiện copy:

Có thể học bản sao.
Có thể chỉnh sửa bản sao.
Có thể xóa bản sao.
Không có quyền chỉnh sửa Set gốc.
Không có quyền xóa Set gốc.

Việc chỉnh sửa bản sao không ảnh hưởng tới Set gốc.

11. VOCABULARY_SET_ITEM — Legacy Draft (superseded for V1)
11.1. Mục đích

Bảng trung gian kết nối Vocabulary và Vocabulary Set.

11.2. Dữ liệu
VOCABULARY_SET_ITEM

- id
- vocabulary_set_id
- vocabulary_id
- created_at
11.3. Constraint

Không cho phép một Vocabulary xuất hiện nhiều lần trong cùng một Set.

UNIQUE(vocabulary_set_id, vocabulary_id)
### 11.4 Vocabulary Set V1 Approved Data Contract

Vocabulary Set V1 materializes only this Set aggregate:

```text
TOPIC --RESTRICT--> VOCABULARY_SET --CASCADE--> VOCABULARY_SET_ITEM --RESTRICT--> VOCABULARY
```

#### VOCABULARY_SET

- `id`: UUID primary key.
- `topic_id`: nullable UUID foreign key to `TOPIC.id`. It is required when `is_public = true` and may be null when `is_public = false`.
- `owner_id`: required UUID foreign key to `USER.id`; derived by Backend, never trusted from client input.
- `name`: required trimmed non-empty `VARCHAR(100)`.
- `description`: nullable `VARCHAR(500)`.
- `cefr_level`: nullable `TEXT`, restricted by `VOCABULARY_SET_cefr_level_check` to `A1`, `A2`, `B1`, `B2`, `C1`, or `NULL`. This is Set-level metadata and is independent of Meaning CEFR (`A1`–`C2`).
- `cover_image_url`: nullable `VARCHAR(2048)` public display URL.
- `cover_storage_key`: nullable `VARCHAR(512)` backend-owned managed-object key. `VOCABULARY_SET_cover_pair_check` requires a non-null key to have a non-null URL.
- `is_public`: required boolean. ADMIN-created System Sets are `true`; USER-created and copied User Sets are `false`.
- `created_at`, `updated_at`.

There is no Set-type enum. The service enforces that System Sets are ADMIN-created/public and User Sets are USER-owned/private. PostgreSQL enforces `CHECK (NOT is_public OR topic_id IS NOT NULL)`. Every non-null `TOPIC -> VOCABULARY_SET` reference uses `ON DELETE RESTRICT` / no cascade. Existing categorized Personal Sets remain valid legacy rows; new Personal Sets are topicless.

The metadata migration is forward-only and performs no backfill or inference: historical rows with null CEFR and null cover fields remain valid and readable. PostgreSQL stores no uploaded image bytes and has no cover blob/`bytea` column. Managed optimized objects live in Supabase Storage; only their public URL and server-owned key are persisted here. An external HTTPS cover has a URL and null key. API projections never expose `cover_storage_key`.

#### VOCABULARY_SET_ITEM

- `id`: UUID primary key.
- `vocabulary_set_id`: required UUID foreign key to `VOCABULARY_SET.id`.
- `vocabulary_id`: required UUID foreign key to `VOCABULARY.id`.
- `position`: required positive integer, persisted as contiguous one-based order within a Set.
- `created_at`.

The migration must enforce `UNIQUE(vocabulary_set_id, vocabulary_id)`, `UNIQUE(vocabulary_set_id, position)` and `CHECK (position > 0)`. Set deletion cascades only to its owned Items. Vocabulary deletion is `RESTRICT` while any Item references it. An Item references Vocabulary only, never a Meaning or Example; CEFR remains only on `VOCABULARY_MEANING`.

#### V1 Aggregate, Copy and Deferred Boundaries

System Sets require one-or-more Items. Private User Sets may be empty drafts. A supplied aggregate `items` collection is the complete desired ordered collection; Backend validates each Vocabulary ID and atomically replaces/reorders owned Items. There is no granular Set Item API.

Copying a System Set creates an independent topicless private User Set with fresh Set/Item IDs, copied name/description and preserved exact Vocabulary IDs/order. No source-link or synchronization is created. Existing categorized rows are not rewritten; restoring `NOT NULL` requires an approved remediation if topicless rows exist.

12. LEARNING_PROGRESS
12.1. Mục đích

Theo dõi tiến độ học của từng User đối với từng Vocabulary.

USER + VOCABULARY
        ↓
LEARNING_PROGRESS
12.2. Dữ liệu dự kiến
LEARNING_PROGRESS

- id
- user_id
- vocabulary_id
- status
- review_count
- revision
- last_reviewed_at
- last_event_id
- next_review_at
- interval_days
- ease_factor
- created_at
- updated_at
12.3. Status

Phiên bản đầu sử dụng:

NEW
LEARNING
LEARNED
NEEDS_REVIEW

SRS V1 persists only `LEARNING`, `LEARNED` and the legacy-compatible `NEEDS_REVIEW` value. `NEW` is conceptual and is represented by the absence of a `LEARNING_PROGRESS` row. `AGAIN` writes `LEARNING` with `interval_days = null` and `next_review_at = last_reviewed_at` so it is due immediately. `HARD`, `GOOD` and `EASY` write `LEARNED` with exact integer-day schedules on the 1/3/7/14/30-day ladder. Effective due state is derived at read time using `next_review_at <= evaluated_at`; reads do not rewrite stored status.

`review_count` is the count of accepted meaningful ratings for the Vocabulary, not an SRS-only history ledger. Every newly accepted rating increments it once. `revision` is a non-negative optimistic concurrency value. `last_event_id` stores only the current accepted event ID so an immediate retry is idempotent; delayed or reordered older events are rejected through revision protection. The original SRS V1 added no event history or session table and left `ease_factor` unused. Streak V1 later supersedes only that historical persistence boundary with the qualifying-session models in section 17; it does not turn Progress into an analytics ledger.
NEW

User chưa có hoạt động học đối với Vocabulary.

LEARNING

User đã bắt đầu học nhưng chưa đạt trạng thái ghi nhớ ổn định.

LEARNED

User đã đạt điều kiện học thành công theo rule của hệ thống.

NEEDS_REVIEW

Vocabulary đã từng được học nhưng cần được ôn tập lại.

Các điều kiện chuyển trạng thái cụ thể được xác định trong Business Logic / PLAN khi triển khai.

12.4. Constraint

Mỗi User chỉ có một Learning Progress cho một Vocabulary:

UNIQUE(user_id, vocabulary_id)

Tiến độ học của User không phụ thuộc vào việc Vocabulary nằm trong Set nào.

Flashcard / Learning V1 uses UUID identifiers and requires:

- Foreign Key `user_id -> USER.id` with an explicit non-cascade/restrict policy.
- Foreign Key `vocabulary_id -> VOCABULARY.id` with `ON DELETE RESTRICT`.
- `status` CHECK allowing `LEARNING`, `LEARNED` or `NEEDS_REVIEW`.
- `review_count >= 0` and `revision >= 0`, both defaulting to `0`.
- nullable `last_event_id`, `last_reviewed_at`, `next_review_at`, `interval_days` and `ease_factor`.
- nullable `interval_days` must be positive when present.
- `created_at` and `updated_at` timestamps.

There is no Topic, Vocabulary Set, Set Item or Meaning foreign key on `LEARNING_PROGRESS`. Deleting a Set or Set Item therefore does not delete progress.

13. Spaced Repetition

For Flashcard / Learning V1, Spaced Repetition, Words to Review and due-date calculation are explicitly deferred. `next_review_at`, `interval_days` and `ease_factor` remain nullable and unchanged by V1 learning events. No SRS service, algorithm, queue, index or additional table is introduced by this feature. The conceptual future direction below does not define V1 behavior.

Spaced Repetition không cần tạo một bảng riêng.

Thông tin cần thiết có thể được lưu trong:

LEARNING_PROGRESS

Các trường liên quan:

last_reviewed_at
next_review_at
interval_days
ease_factor
review_count

Backend chịu trách nhiệm tính toán lịch ôn tập.

Luồng khái niệm:

User completes learning activity
        ↓
Learning Service
        ↓
Evaluate learning result
        ↓
Update Learning Progress
        ↓
Calculate next review

Thuật toán Spaced Repetition cụ thể chưa được cố định trong Database Design.

AI Agent không được tự ý thêm entity hoặc bảng riêng chỉ để phục vụ thuật toán Spaced Repetition.

14. USER_DAILY_PROGRESS

> **Deferred model:** `USER_DAILY_PROGRESS` is not created or used by XP & Level V1. Section 14 remains future Daily Goal design direction; the active XP persistence contract is `USER.total_xp` plus internal `XP_REWARD` in section 21.3.

14.1. Mục đích

Lưu tiến độ XP của User theo từng ngày để phục vụ:

Daily XP Goal.
Daily XP progress.
Goal completion.
Daily Goal bonus.

Không reset một trường today_xp trực tiếp trong USER.

14.2. Dữ liệu dự kiến
USER_DAILY_PROGRESS

- id
- user_id
- date
- activity_xp
- bonus_xp
- goal_completed
- created_at
- updated_at
14.3. Quy tắc

Mỗi User chỉ có một record cho một ngày:

UNIQUE(user_id, date)

Nếu User chưa có record của ngày hiện tại:

today_xp = 0

Khi User phát sinh learning activity:

Learning Activity
        ↓
Calculate XP
        ↓
Create / Update USER_DAILY_PROGRESS

Không cần cron job để reset XP hàng ngày.

14.4. Activity XP

activity_xp chỉ lưu XP từ các hoạt động học.

Không bao gồm Daily Goal bonus.

Điều này giúp tránh việc bonus XP tự tạo điều kiện để hoàn thành Daily Goal.

14.5. Daily Goal Bonus

Daily Goal bonus được tính:

20% of Daily XP Goal

với giới hạn:

Minimum = 10 XP
Maximum = 40 XP

Ví dụ:

Goal 50  → Bonus 10 XP
Goal 100 → Bonus 20 XP
Goal 150 → Bonus 30 XP
Goal 200 → Bonus 40 XP

Bonus chỉ được nhận tối đa một lần trong một ngày.

goal_completed = true khi:

activity_xp >= user's daily_xp_goal

Bonus không được tính vào điều kiện hoàn thành Daily Goal.

15. Quiz V1 Persistence Boundary

15.1. Active V1 storage

Quiz V1 supports only `MULTIPLE_CHOICE`, but introduces no Quiz table, enum, session, attempt, question, choice, answer, result, score or accuracy persistence. The historical typed-answer and Unscramble contracts are inactive.

Quiz runs are transient. Stable choice ordering/identity and opaque `question_revision` values are derived at runtime and require no stored server session. Outside-Set canonical Vocabulary is used only as distractor material and never as a Progress target.

15.2. Existing data reused

An accepted Quiz answer transactionally updates the existing `LEARNING_PROGRESS` row for `(user_id, vocabulary_id)` and, when first-correct reward eligibility exists, creates `QUIZ_FIRST_CORRECT` plus increments `USER.total_xp` in that same transaction:

- correct → `LEARNED`;
- incorrect → `LEARNING`;
- both increment `review_count` and `revision` exactly once;
- `last_reviewed_at` and `last_event_id` are updated;
- nullable future SRS fields remain unchanged/null.

The current `last_event_id`/`revision` fields provide immediate-current-event mutation idempotency and stale-event protection. `XP_REWARD` retains only positive reward deduplication evidence needed to recover original positive `xp_earned`; it is not a Quiz attempt/history ledger and does not persist an exact historical response.

15.3. Runtime-only feedback

Answer normalization, correctness and per-character Unicode-code-point feedback are computed by the Backend at request time and returned transiently. They are not stored.

15.4. Legacy/future references

Any later generic diagram, index, foreign-key list, transaction example or implementation-order list that mentions `QUIZ_ATTEMPT` or Quiz history describes a legacy/future product direction only. The active XP exception is the internal `XP_REWARD` deduplication contract in section 21.3; it is not Quiz history.

16. Pronunciation Data Principle

Pronunciation là một module học tập riêng, không phải Quiz Type.

Thông tin phát âm mẫu được lưu trong:

VOCABULARY

├── phonetic
└── pronunciation_url

User có thể:

Nghe phát âm mẫu
        ↓
Tự phát âm
        ↓
Hệ thống phân tích
        ↓
Feedback

Ở phiên bản đầu:

Không bắt buộc lưu audio của User vào Database.
Không bắt buộc tạo PRONUNCIATION_ATTEMPT.
Không tạo các bảng pronunciation riêng nếu chưa có nhu cầu thực tế.

Speaking Practice V1 đã được phê duyệt với boundary read-only rõ ràng: không lưu audio, transcript, classification result hoặc attempt; không tạo `PRONUNCIATION_ATTEMPT`; và không ghi Learning Progress, SRS, XP, Level, Streak hay Achievement. Activity chỉ đọc Vocabulary/Set identity đã được authorize qua Learning `NORMAL`. Mọi persistence hoặc pronunciation scoring sau V1 cần SPEC/PLAN, schema và migration approval riêng.

Speaking Practice is explicitly non-qualifying in Streak V1. Any future change to that boundary requires a separately approved SPEC/PLAN and cannot be inferred from the active schema.

Nếu sau này cần lưu lịch sử pronunciation attempt, phải thiết kế migration và cập nhật tài liệu Database trước khi triển khai.

17. STREAK V1 PERSISTENCE

17.1. Mục đích và authority

Backend-owned Learning Sessions prove completion of an immutable NORMAL, SRS or Quiz snapshot. `STREAK_DAY` records at most one qualifying application day per USER. `current_streak` is a read-time projection from retained day rows; it is not a column on `USER`, and V1 has no persisted `longest_streak`.

17.2. Enums

- `LEARNING_SESSION_MODE`: `NORMAL`, `SRS`, `QUIZ`.
- `LEARNING_SESSION_STATUS`: `ACTIVE`, `COMPLETED`; effective `EXPIRED` is projected when an ACTIVE session reaches `expires_at`.
- `SESSION_ITEM_EVIDENCE`: `NORMAL_REVEALED`, `SRS_HARD`, `SRS_GOOD`, `SRS_EASY`, `QUIZ_CORRECT`, `QUIZ_INCORRECT`. SRS `AGAIN` intentionally leaves evidence null.

17.3. `LEARNING_SESSION`

Stores `id`, owner `user_id`, nullable current `vocabulary_set_id`, immutable `set_id_snapshot`, mode/status, idempotent `create_operation_id`, `snapshot_size`, Backend-authored timestamps, nullable completion identity and relations. Constraints enforce snapshot size `1..10`, exact `expires_at = created_at + 7 days`, and consistent ACTIVE versus COMPLETED fields. Unique `(user_id, create_operation_id)` and `(user_id, completion_event_id)` prevent duplicate creation/completion. USER deletion is `RESTRICT`; Set deletion uses `SET NULL` without changing the snapshot scalar.

| Column | PostgreSQL type | Nullability, default and key |
| --- | --- | --- |
| `id` | `UUID` | NOT NULL; PK; no database default (Prisma supplies the UUID) |
| `user_id` | `UUID` | NOT NULL; FK to `USER(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`) |
| `vocabulary_set_id` | `UUID` | NULL; FK to `VOCABULARY_SET(id)` (`ON DELETE SET NULL`, `ON UPDATE CASCADE`) |
| `set_id_snapshot` | `UUID` | NOT NULL |
| `mode` | `LEARNING_SESSION_MODE` | NOT NULL |
| `status` | `LEARNING_SESSION_STATUS` | NOT NULL; default `ACTIVE` |
| `create_operation_id` | `UUID` | NOT NULL |
| `snapshot_size` | `INTEGER` | NOT NULL |
| `created_at` | `TIMESTAMP(3)` | NOT NULL; default `(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')` |
| `expires_at` | `TIMESTAMP(3)` | NOT NULL |
| `completed_at` | `TIMESTAMP(3)` | NULL |
| `completion_event_id` | `UUID` | NULL |

Material non-unique indexes: `(user_id, status, expires_at)` and `(vocabulary_set_id)`. The two uniqueness constraints above also create their corresponding unique indexes.

17.4. `LEARNING_SESSION_ITEM`

Stores the immutable Vocabulary identity and position plus optional evidence triple. Positions are `0..9`; `(session_id, vocabulary_id)` and `(session_id, position)` are unique. Evidence, event ID and acceptance timestamp are either all null or all present, and `evidence_event_id` is globally unique. Session deletion cascades only to its owned items.

| Column | PostgreSQL type | Nullability, default and key |
| --- | --- | --- |
| `id` | `UUID` | NOT NULL; PK; no database default (Prisma supplies the UUID) |
| `session_id` | `UUID` | NOT NULL; FK to `LEARNING_SESSION(id)` (`ON DELETE CASCADE`, `ON UPDATE CASCADE`) |
| `vocabulary_id` | `UUID` | NOT NULL; immutable snapshot identity (no FK) |
| `position` | `INTEGER` | NOT NULL |
| `evidence` | `SESSION_ITEM_EVIDENCE` | NULL |
| `evidence_event_id` | `UUID` | NULL; unique when present |
| `evidence_at` | `TIMESTAMP(3)` | NULL |

There is no additional material non-unique index. The unique constraints on `(session_id, vocabulary_id)`, `(session_id, position)` and `evidence_event_id` create unique indexes.

17.5. `LEARNING_SESSION_SRS_RECEIPT`

Stores globally unique `event_id`, exact `session_item_id`, rating, expected/accepted revisions and authoritative acceptance instant. Rating is constrained to `AGAIN`, `HARD`, `GOOD` or `EASY`; revisions are non-negative and `accepted_revision = expected_revision + 1`. The receipt provides session-aware SRS retry/idempotency metadata; it is not qualification evidence or an analytics history. Deleting an owned Session Item cascades to its receipts.

| Column | PostgreSQL type | Nullability, default and key |
| --- | --- | --- |
| `event_id` | `UUID` | NOT NULL; PK; no database default |
| `session_item_id` | `UUID` | NOT NULL; FK to `LEARNING_SESSION_ITEM(id)` (`ON DELETE CASCADE`, `ON UPDATE CASCADE`) |
| `rating` | `VARCHAR(5)` | NOT NULL |
| `expected_revision` | `INTEGER` | NOT NULL |
| `accepted_revision` | `INTEGER` | NOT NULL |
| `accepted_at` | `TIMESTAMP(3)` | NOT NULL |

Material non-unique index: `(session_item_id, accepted_revision)`.

17.6. `STREAK_DAY`

Stores `id`, `user_id`, application `activity_date`, nullable `first_session_id` and `created_at`. Unique `(user_id, activity_date)` is the same-day concurrency/deduplication boundary. USER deletion is `RESTRICT`; deleting a retained session sets `first_session_id` to null without deleting the qualifying day. Application dates come from Backend completion time converted to `Asia/Ho_Chi_Minh`.

| Column | PostgreSQL type | Nullability, default and key |
| --- | --- | --- |
| `id` | `UUID` | NOT NULL; PK; no database default (Prisma supplies the UUID) |
| `user_id` | `UUID` | NOT NULL; FK to `USER(id)` (`ON DELETE RESTRICT`, `ON UPDATE CASCADE`) |
| `activity_date` | `DATE` | NOT NULL |
| `first_session_id` | `UUID` | NULL; FK to `LEARNING_SESSION(id)` (`ON DELETE SET NULL`, `ON UPDATE CASCADE`) |
| `created_at` | `TIMESTAMP(3)` | NOT NULL; default `(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')` |

There is no additional material non-unique index. Unique `(user_id, activity_date)` creates the deduplication index.

17.7. Completion, retention and migration

Terminal Progress/XP where applicable, item evidence, session completion and Streak-day insertion share the approved transaction boundary. NORMAL produces no Progress or XP mutation. Sessionless SRS/Quiz paths create no session evidence or Streak day.

`STREAK_DAY` is durable account-lifetime product state. Sessions, items and receipts are retained in V1 for replay/recovery; no scheduled purge or cron exists. A future account-deletion/anonymization flow must explicitly handle dependent records in a separately approved transaction. The additive migrations created no historical sessions/items/receipts/days and did not reinterpret or modify existing USER, Progress or XP data.

Speaking, login, browsing, opening or abandoning an activity do not create these records. V1 has no Streak Freeze, Daily Goal integration or longest-Streak aggregate.

18. ACHIEVEMENT
18.1. Mục đích

Lưu danh sách thành tích của hệ thống.

Ví dụ:

First Lesson
Vocabulary Beginner
7 Day Streak
100 Words
500 XP
18.2. Dữ liệu dự kiến
ACHIEVEMENT

- id
- name
- description
- icon_url
- condition_type
- condition_value
- created_at
- updated_at
18.3. Condition Type

Ví dụ:

WORDS_LEARNED
XP_REACHED
STREAK_REACHED
QUIZ_COMPLETED

condition_value là giá trị cần đạt.

Ví dụ:

condition_type = STREAK_REACHED
condition_value = 7
19. USER_ACHIEVEMENT
19.1. Mục đích

Lưu Achievement mà User đã đạt được.

19.2. Dữ liệu
USER_ACHIEVEMENT

- id
- user_id
- achievement_id
- achieved_at
19.3. Constraint

Không cho phép User nhận cùng một Achievement nhiều lần nếu Achievement đó chỉ có thể đạt một lần.

UNIQUE(user_id, achievement_id)
20. Level Data Principle

Level là một phần của Gamification nhưng không được lưu trực tiếp trong Database ở phiên bản đầu.

Level được tính từ:

USER.total_xp

Backend Service chịu trách nhiệm xác định Level.

20.1. Level Range

Phiên bản đầu có:

LEVEL 1 → LEVEL 15

Level 15 là Level tối đa.

User vẫn có thể tiếp tục nhận XP sau khi đạt Level 15.

Ví dụ:

User đạt Level 15
        ↓
Tiếp tục học
        ↓
Total XP tiếp tục tăng
        ↓
Level vẫn = 15

Không giới hạn total_xp ở Level 15.

20.2. Level Threshold

Level 2 bắt đầu tại:

50 XP

Bảng Level threshold cụ thể chưa được xem là Database Schema và phải được quản lý ở Backend configuration/business logic.

AI Agent không được tự ý tạo cột level hoặc bảng LEVEL nếu chưa có requirement mới.

21. Gamification Data Principle

Gamification bao gồm:

XP
Level
Daily Goal
Streak
Achievement

XP/Level and Streak now have separate active boundaries. Daily Goal and Achievement remain deferred; active Streak persistence is defined in section 17.

Trong đó:

XP được lưu trong USER.total_xp.
Level được tính từ USER.total_xp.
Daily Goal được lưu trong USER.daily_xp_goal.
Daily XP được lưu trong USER_DAILY_PROGRESS.
Streak days are persisted in `STREAK_DAY`; current Streak is projected by Backend business logic rather than stored as an aggregate row.
Achievement được quản lý bởi ACHIEVEMENT + USER_ACHIEVEMENT.
21.1. XP Rules

Phiên bản đầu sử dụng một XP rule chung cho tất cả User:

Activity	XP
Học từ mới lần đầu	+3
Review từ đã học	+1
Quiz đúng	+3
Quiz sai	+0
Lặp lại cùng learning event	+0

Daily Goal bonus được tính riêng theo quy tắc tại USER_DAILY_PROGRESS.

XP chỉ được cộng cho learning event hợp lệ.

Không cộng XP chỉ vì:

Mở Flashcard.
Refresh trang.
Click lại cùng một action không tạo learning event mới.
Gửi lại cùng request do retry/network issue.
21.2. XP và Learning Progress

Learning Progress và XP là hai khái niệm độc lập.

LEARNING_PROGRESS
→ User đã học gì và đang ở trạng thái nào.

XP
→ User đã thực hiện bao nhiêu hoạt động được tính điểm.

Không được suy luận rằng:

1 XP = 1 learned word

### 21.3. XP & Level V1 Active Persistence Contract

`USER.total_xp` là authoritative cumulative balance. Level được Backend derive từ balance này, không có cột `level` hoặc bảng `LEVEL`.

`XP_REWARD` là bảng append-only lưu duy nhất positive reward deduplication evidence:

| Field | Contract |
|---|---|
| `id` | UUID primary key, generated |
| `user_id` | UUID NOT NULL, FK đến `USER.id`, `ON DELETE RESTRICT`, `ON UPDATE CASCADE` |
| `vocabulary_id` | UUID NOT NULL, FK đến `VOCABULARY.id`, `ON DELETE RESTRICT`, `ON UPDATE CASCADE` |
| `reward_type` | enum `SRS_INITIAL`, `QUIZ_FIRST_CORRECT`, `SRS_DUE_REVIEW` |
| `reward_cycle` | integer NOT NULL; cycle `0` cho initial/Quiz, positive pre-event Progress revision cho due review |
| `source_event_id` | UUID NOT NULL |
| `xp_amount` | positive integer; `3` cho initial/Quiz, `1` cho due review |
| `created_at` | immutable timestamp, default current time |

Database enforce unique `(user_id, vocabulary_id, reward_type, reward_cycle)` và unique `(user_id, source_event_id)`, cùng checks cho positive amount, nonnegative cycle và exact type/cycle/amount combinations. Index `XP_REWARD_vocabulary_id_idx` hỗ trợ restrictive Vocabulary reference lookup. Application không cung cấp reward list/update/delete API.

Progress mutation, positive reward insert và atomic `USER.total_xp` increment nằm trong cùng transaction. Zero-XP events không tạo reward row. Immediate current-event replay không mutate, lấy original positive amount từ reward row nếu có và trả current total/Level projection. Reward identity dùng exact USER/Vocabulary UUID; Set, run, spelling và frontend state không phải identity.

Migration theo no-backfill Policy A: không tạo reward row, không cộng XP, không suy luận từ historical Progress/status/timestamp/`review_count`, và giữ nguyên mọi balance. Reward rows được giữ qua Set membership removal, Set deletion, reload, restart và session cleanup. Final Set membership removal vẫn chỉ xóa membership; future account/Vocabulary hard deletion hoặc retention khác cần contract riêng.

`XP_REWARD` không phải XP transaction-history product surface; tổng reward rows không bắt buộc bằng `USER.total_xp` vì migration giữ nguyên legacy balances. Daily Goal/Daily Goal bonus, Streak và Achievement persistence không thuộc XP & Level V1.
22. COMMUNITY_POST
22.1. Mục đích

Lưu bài đăng trong khu vực Community.

Community là feature hỗ trợ việc chia sẻ và khám phá nội dung học tập liên quan đến Vocabulary Set.

22.2. Dữ liệu dự kiến
COMMUNITY_POST

- id
- user_id
- vocabulary_set_id (nullable)
- title
- content
- created_at
- updated_at
22.3. Sharing Rule

Community Post không chuyển quyền sở hữu Vocabulary Set.

User A
  ↓
Owns Vocabulary Set A
  ↓
Creates Community Post
  ↓
Shares Set A
  ↓
User B copies Set A

Set gốc vẫn thuộc User A.

User B nhận được một Vocabulary Set mới thuộc User B.

23. COMMUNITY_COMMENT
23.1. Mục đích

Lưu bình luận của User trên bài đăng.

23.2. Dữ liệu
COMMUNITY_COMMENT

- id
- post_id
- user_id
- content
- created_at
- updated_at

Relationship:

COMMUNITY_POST 1 ─── N COMMUNITY_COMMENT

USER 1 ─── N COMMUNITY_COMMENT
24. Entity Relationship Overview

Mô hình quan hệ tổng quát:

                         ┌──────────────────┐
                         │       USER       │
                         └────────┬─────────┘
                                  │
              ┌───────────────────┼────────────────────┐
              │                   │                    │
              ▼                   ▼                    ▼
     ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
     │ LEARNING_       │ │ USER_DAILY_     │ │   STREAK_DAY    │
     │ PROGRESS        │ │ PROGRESS        │ └─────────────────┘
     └────────┬────────┘ └─────────────────┘
              │
              │
              ▼
       ┌─────────────────┐
       │   VOCABULARY    │
       └────────┬────────┘
                │
        ┌───────┴──────────────┐
        │                      │
        ▼                      ▼
┌─────────────────────┐ ┌─────────────────────┐
│ VOCABULARY_MEANING  │ │ VOCABULARY_SET_ITEM │
└──────────┬──────────┘ └──────────┬──────────┘
           │                       │
           ▼                       ▼
┌─────────────────────┐    ┌─────────────────┐
│ VOCABULARY_EXAMPLE  │    │ VOCABULARY_SET  │
└─────────────────────┘    └────────┬────────┘
                                    │
                                    ▼
                                  TOPIC

USER
 ├── LEARNING_SESSION
 ├── VOCABULARY_SET
 ├── COMMUNITY_POST
 ├── COMMUNITY_COMMENT
 └── USER_ACHIEVEMENT
                  │
                  ▼
            ACHIEVEMENT

COMMUNITY_POST
       │
       ▼
COMMUNITY_COMMENT
25. Main Relationships
Relationship	Cardinality
USER → AUTH_SESSION	1:N
USER → LEARNING_PROGRESS	1:N
VOCABULARY → LEARNING_PROGRESS	1:N
USER → USER_DAILY_PROGRESS	1:N
USER → QUIZ_ATTEMPT	1:N (future/deferred; not materialized)
VOCABULARY → QUIZ_ATTEMPT	1:N (future/deferred; not materialized)
USER → LEARNING_SESSION	1:N
VOCABULARY_SET → LEARNING_SESSION	1:N through the nullable current relation
LEARNING_SESSION → LEARNING_SESSION_ITEM	1:N
LEARNING_SESSION_ITEM → LEARNING_SESSION_SRS_RECEIPT	1:N
USER → STREAK_DAY	1:N
LEARNING_SESSION → STREAK_DAY	1:N through nullable `first_session_id`
TOPIC → VOCABULARY_SET	1:N
VOCABULARY → VOCABULARY_MEANING	1:N
VOCABULARY_MEANING → VOCABULARY_EXAMPLE	1:N
USER → VOCABULARY_SET	1:N
VOCABULARY_SET → VOCABULARY_SET_ITEM	1:N
VOCABULARY → VOCABULARY_SET_ITEM	1:N
USER → COMMUNITY_POST	1:N
VOCABULARY_SET → COMMUNITY_POST	1:N
COMMUNITY_POST → COMMUNITY_COMMENT	1:N
USER → COMMUNITY_COMMENT	1:N
USER → USER_ACHIEVEMENT	1:N
ACHIEVEMENT → USER_ACHIEVEMENT	1:N
26. Indexing Strategy

Index chỉ được thêm khi có nhu cầu truy vấn thực tế.

Các index quan trọng dự kiến:

USER
UNIQUE(email)
AUTH_SESSION
UNIQUE(session_identifier_hash)
TOPIC

Có thể index:

name

Nếu Topic được tìm kiếm thường xuyên.

VOCABULARY

`UNIQUE INDEX` on `LOWER(word)` is required by Vocabulary V1 for case-insensitive uniqueness. No `difficulty_level` index exists in V1.

VOCABULARY_MEANING
vocabulary_id
VOCABULARY_EXAMPLE
meaning_id
VOCABULARY_SET
owner_id
topic_id
is_public
VOCABULARY_SET_ITEM
vocabulary_set_id
vocabulary_id

UNIQUE(vocabulary_set_id, vocabulary_id)
LEARNING_PROGRESS
user_id
vocabulary_id
next_review_at

UNIQUE(user_id, vocabulary_id)
USER_DAILY_PROGRESS
user_id
date

UNIQUE(user_id, date)
QUIZ_ATTEMPT
user_id
vocabulary_id
created_at
LEARNING_SESSION
UNIQUE(user_id, create_operation_id)
UNIQUE(user_id, completion_event_id)

LEARNING_SESSION_ITEM
UNIQUE(session_id, vocabulary_id)
UNIQUE(session_id, position)
UNIQUE(evidence_event_id)

LEARNING_SESSION_SRS_RECEIPT
PRIMARY KEY(event_id)

STREAK_DAY
UNIQUE(user_id, activity_date)
ACHIEVEMENT

Có thể index:

condition_type

nếu cần cho truy vấn kiểm tra Achievement.

USER_ACHIEVEMENT
user_id
achievement_id

UNIQUE(user_id, achievement_id)
COMMUNITY_POST
user_id
vocabulary_set_id
created_at
COMMUNITY_COMMENT
post_id
user_id
created_at
27. Foreign Key Rules

Các relationship quan trọng phải sử dụng Foreign Key.

Ví dụ:

VOCABULARY_SET.topic_id
    → TOPIC.id
VOCABULARY_MEANING.vocabulary_id
    → VOCABULARY.id
VOCABULARY_EXAMPLE.meaning_id
    → VOCABULARY_MEANING.id
VOCABULARY_SET.owner_id
    → USER.id
VOCABULARY_SET_ITEM.vocabulary_set_id
    → VOCABULARY_SET.id
VOCABULARY_SET_ITEM.vocabulary_id
    → VOCABULARY.id
LEARNING_PROGRESS.user_id
    → USER.id
LEARNING_PROGRESS.vocabulary_id
    → VOCABULARY.id
USER_DAILY_PROGRESS.user_id
    → USER.id
QUIZ_ATTEMPT.user_id
    → USER.id
QUIZ_ATTEMPT.vocabulary_id
    → VOCABULARY.id
COMMUNITY_POST.user_id
    → USER.id
COMMUNITY_POST.vocabulary_set_id
    → VOCABULARY_SET.id
COMMUNITY_COMMENT.post_id
    → COMMUNITY_POST.id
COMMUNITY_COMMENT.user_id
    → USER.id
USER_ACHIEVEMENT.user_id
    → USER.id
USER_ACHIEVEMENT.achievement_id
    → ACHIEVEMENT.id
AUTH_SESSION.user_id
  → USER.id

Foreign Key behavior phải được cân nhắc theo từng entity.

Không được sử dụng cascade delete một cách tùy tiện.

Đặc biệt cần thận trọng với:

User.
Vocabulary.
Vocabulary Set.
Learning Progress.
Daily Progress.
Quiz History.
Community Post.
Achievement.

Dữ liệu lịch sử học tập không nên bị xóa ngoài ý muốn chỉ vì một entity liên quan bị thay đổi.

28. Data Integrity

Database phải đảm bảo:

Unique

Các dữ liệu cần unique phải được kiểm soát ở Database.

Ví dụ:

USER.email
LEARNING_PROGRESS(user_id, vocabulary_id)
USER_DAILY_PROGRESS(user_id, date)
VOCABULARY_SET_ITEM(vocabulary_set_id, vocabulary_id)
USER_ACHIEVEMENT(user_id, achievement_id)
AUTH_SESSION.session_identifier_hash
Not Null

Các trường bắt buộc phải được xác định rõ là NOT NULL.

Ví dụ:

USER.email
USER.password_hash
USER.role
VOCABULARY.word
VOCABULARY_MEANING.meaning_vi
TOPIC.name
VOCABULARY_SET.name
USER_DAILY_PROGRESS.date
Foreign Key

Các relationship quan trọng phải được đảm bảo bằng Foreign Key.

29. Soft Delete

Không mặc định thêm deleted_at vào tất cả các bảng.

Chỉ sử dụng soft delete cho entity khi nghiệp vụ thực tế yêu cầu khôi phục hoặc giữ lịch sử.

Ví dụ có thể cân nhắc:

COMMUNITY_POST

hoặc dữ liệu quản trị cần giữ lịch sử.

AI Agent không được tự động thêm soft delete vào toàn bộ schema.

30. Timestamps

Các entity chính nên sử dụng:

created_at
updated_at

Không phải mọi bảng đều bắt buộc có updated_at.

Các bảng event/history có thể chỉ cần:

created_at

Ví dụ:

QUIZ_ATTEMPT
USER_ACHIEVEMENT
VOCABULARY_EXAMPLE
31. Learning Data Principle

Learning Progress là dữ liệu theo User.

USER + VOCABULARY
        ↓
LEARNING_PROGRESS

Mỗi cặp:

(user_id, vocabulary_id)

chỉ nên có một Learning Progress record.

Điều này giúp hệ thống có thể truy vấn:

Các từ User chưa học.

Các từ User đang học.

Các từ cần ôn hôm nay.

Các từ đã learned.


Tiến độ học của User không phụ thuộc vào việc Vocabulary nằm trong Set nào.

Ví dụ:

User A học "work" từ Admin Set
        ↓
Learning Progress của User A

User A học "work" từ Community Set
        ↓
Vẫn sử dụng Learning Progress của User A đối với "work"
32. Gamification Data Principle

Gamification bao gồm:

XP
Level
Daily Goal
Streak
Achievement

Trong đó:

XP được lưu trực tiếp trong USER.
Level được tính từ USER.total_xp.
Level tối đa là 15 ở phiên bản đầu.
Daily Goal được lưu trong USER.daily_xp_goal.
Daily XP được lưu trong USER_DAILY_PROGRESS.
Streak days được lưu trong `STREAK_DAY`; current Streak được Backend project khi đọc.
Achievement được quản lý bởi ACHIEVEMENT + USER_ACHIEVEMENT.

Không tạo bảng XP history/audit cho từng event. `XP_REWARD` là ngoại lệ active tối thiểu để deduplicate các positive reward đã duyệt, không phải transaction-history UI hay general event ledger.

Nếu sau này cần lịch sử XP, có thể bổ sung:

XP_TRANSACTION

nhưng không tạo ở phiên bản đầu nếu chưa cần thiết.

33. Vocabulary Set Data Principle

Vocabulary Set có hai nguồn chính:

ADMIN
  ↓
PUBLIC SET

USER
  ↓
PRIVATE SET
Admin Public Set

User có thể:

View
Learn
Copy

nhưng không thể:

Edit original
Delete original
User Private Set

Owner có thể:

View
Learn
Edit
Delete
Copy

Copy Set không tạo relationship ownership mới với Set gốc.

Hệ thống tạo:

New VOCABULARY_SET
        +
New VOCABULARY_SET_ITEM records

Set mới thuộc User thực hiện copy.

Không cần tạo các bảng:

VOCABULARY_SET_DOWNLOAD
VOCABULARY_SET_COPY
VOCABULARY_SET_OWNER

cho nghiệp vụ này.

34. Community Data Principle

Community là module hỗ trợ hệ thống học từ vựng.

Database Community ở phiên bản đầu tập trung vào:

COMMUNITY_POST
COMMUNITY_COMMENT

COMMUNITY_POST có thể liên kết với VOCABULARY_SET để hỗ trợ chia sẻ Vocabulary Set.

Luồng chia sẻ:

USER
  ↓
Owns VOCABULARY_SET
  ↓
Creates COMMUNITY_POST
  ↓
Shares VOCABULARY_SET
  ↓
Other User
  ↓
Copies VOCABULARY_SET
  ↓
New Private VOCABULARY_SET

Community không làm thay đổi ownership của Set gốc.

Không mặc định triển khai:

Chat realtime.
Follow user.
Friend system.
Notification system.
Reaction system.
Report system.

Các feature này chỉ được thêm khi được xác định rõ trong phạm vi dự án.

35. Admin Data

Không tạo bảng ADMIN riêng.

Admin là một User có:

USER.role = ADMIN

Admin sử dụng các quyền đặc biệt để:

Quản lý Vocabulary.
Quản lý Vocabulary Meaning.
Quản lý Vocabulary Example.
Quản lý Topic.
Quản lý Vocabulary Set hệ thống.
Quản lý Achievement.
Quản lý Community Content.
Quản lý User khi cần.
Xem dữ liệu thống kê hệ thống.

Authorization phải được xử lý ở Backend.

36. Database Security

Frontend không được truy cập trực tiếp PostgreSQL.

Luồng dữ liệu:

React
  ↓
REST API
  ↓
Express Backend
  ↓
Service
  ↓
Repository / Prisma
  ↓
PostgreSQL / Supabase

Database credentials phải được lưu trong environment variables.

Không commit:

DATABASE_URL
JWT_SECRET
SUPABASE_SECRET_KEY

hoặc các secret tương tự vào Git repository.

37. Transaction

Transaction được sử dụng khi một business operation cập nhật nhiều dữ liệu và cần đảm bảo tính toàn vẹn.

Ví dụ:

Submit Quiz
    ↓
Save Quiz Attempt
    ↓
Update Learning Progress
    ↓
Update XP
    ↓
Update Daily Progress
    ↓
Update Streak
    ↓
Check Achievement

Nếu nghiệp vụ yêu cầu các bước trên thành một atomic operation, Backend Service phải sử dụng Database Transaction.

Copy Vocabulary Set

Copy Vocabulary Set cũng nên được thực hiện trong một transaction:

Create New Vocabulary Set
        ↓
Copy Vocabulary Set Items
        ↓
Commit

Nếu một bước thất bại, toàn bộ operation phải được rollback để tránh tạo Set không đầy đủ.

Không tự động sử dụng transaction cho mọi query đơn giản.

38. Initial Database Scope — Historical Conceptual Draft

The list below records the original project draft and is not the current physical schema inventory. In particular, `QUIZ_ATTEMPT`, `USER_DAILY_PROGRESS`, `STREAK`, Achievement and Community entities may remain deferred, while the active Streak V1 physical models are documented in section 17.

Phiên bản đầu tiên của Database dự kiến gồm:

1. USER
2. AUTH_SESSION
3. TOPIC
4. VOCABULARY
5. VOCABULARY_MEANING
6. VOCABULARY_EXAMPLE
7. VOCABULARY_SET
8. VOCABULARY_SET_ITEM
9. LEARNING_PROGRESS
10. USER_DAILY_PROGRESS
11. QUIZ_ATTEMPT
12. STREAK (superseded by active `LEARNING_SESSION`, `LEARNING_SESSION_ITEM`, `LEARNING_SESSION_SRS_RECEIPT` and `STREAK_DAY`)
13. ACHIEVEMENT
14. USER_ACHIEVEMENT
15. COMMUNITY_POST
16. COMMUNITY_COMMENT

Tổng cộng:

16 tables

Database application schema trên Supabase hiện đang empty và chưa có migration application trước đó. Vì vậy, TASK-001 có thể tạo migration đầu tiên để materialize `USER` và `AUTH_SESSION` cùng relationship và constraints đã được phê duyệt.

Đây là phạm vi Database dự kiến, không phải yêu cầu bắt buộc phải giữ nguyên đúng 16 bảng trong mọi trường hợp.

Trong quá trình thiết kế chi tiết, nếu phát hiện một entity không cần thiết hoặc có thể xử lý bằng entity hiện tại, AI Agent có thể đề xuất loại bỏ hoặc điều chỉnh sau khi phân tích và được phê duyệt.

Ngược lại, AI Agent không được tự ý mở rộng Database thành nhiều entity hoặc bảng mới chỉ vì mục đích "enterprise", overengineering hoặc dự đoán các nhu cầu chưa được xác định trong phạm vi dự án.

Các feature như Pronunciation và Spaced Repetition không tạo thêm table riêng ở phiên bản đầu nếu dữ liệu có thể được xử lý bằng các entity hiện tại.

Nếu phát sinh yêu cầu cần bổ sung entity hoặc table mới, AI Agent phải phân tích lý do, tác động và đề xuất trước khi thực hiện.

39. Future Extension

Các entity sau có thể được xem xét trong tương lai:

XP_TRANSACTION
NOTIFICATION
VOCABULARY_FAVORITE
USER_FOLLOW
COMMUNITY_REACTION
COMMUNITY_REPORT
QUIZ_SESSION
AI_GENERATION_HISTORY
PRONUNCIATION_ATTEMPT

Những entity này không thuộc Initial Database Scope.

Đây chỉ là các hướng mở rộng tiềm năng, không phải thiết kế đã được phê duyệt.

AI Agent không được tự tạo các entity này nếu feature tương ứng chưa được xác định và phê duyệt.

40. Database Change Rules

AI Agent phải tuân thủ:

Không được tự ý
Đổi PostgreSQL sang Database khác.
Xóa entity quan trọng.
Đổi relationship quan trọng.
Thêm hàng loạt bảng không có trong scope.
Đưa business logic vào Database thay vì Backend.
Cho Frontend truy cập Database trực tiếp.
Lưu plaintext password.
Bỏ Foreign Key khỏi relationship quan trọng.
Tạo bảng riêng cho từng Quiz Type nếu chưa có lý do nghiệp vụ.
Tạo bảng riêng cho USER và ADMIN.
Tạo bảng riêng cho Copy/Download Vocabulary Set nếu nghiệp vụ hiện tại không yêu cầu.
Tạo bảng riêng cho Spaced Repetition chỉ vì có thuật toán ôn tập.
Tạo bảng riêng cho Pronunciation nếu chưa có nhu cầu lưu lịch sử pronunciation attempt.
Tạo bảng riêng cho Level chỉ để lưu Level hiện tại.
Tạo bảng riêng cho Daily Goal nếu dữ liệu có thể được quản lý bằng USER và USER_DAILY_PROGRESS.
Được phép
Bổ sung index khi có lý do về query performance.
Bổ sung constraint để bảo vệ data integrity.
Điều chỉnh tên field cho nhất quán.
Điều chỉnh kiểu dữ liệu nếu có lý do kỹ thuật.
Đề xuất entity mới khi feature yêu cầu.
Tạo migration khi business requirement thay đổi.
Điều chỉnh Foreign Key behavior nếu có lý do rõ ràng về data integrity.

Mọi thay đổi làm ảnh hưởng đến domain model hoặc relationship quan trọng phải được người phát triển phê duyệt trước.

41. Source of Truth

Các tài liệu trong project có vai trò khác nhau:

AGENTS.md
→ Global project rules và development constraints.
PROJECT_OVERVIEW.md
→ Business scope và phạm vi tổng thể của hệ thống.
ARCHITECTURE.md
→ Kiến trúc và technical direction của hệ thống.
DATABASE.md
→ Data model và database design.
API_SPEC.md
→ API contract.
UI_UX_SPEC.md
→ UI/UX behavior và user flow.
FEATURE_STATUS.md
→ Theo dõi trạng thái implementation của feature.
→ Không phải source of truth cho business requirement.
Approved SPEC / PLAN / TASK
→ Requirement và implementation plan cụ thể cho từng change.

Nếu có mâu thuẫn giữa implementation hiện tại và các tài liệu trên,

AI Agent không được tự ý chọn một bên và tiếp tục.

AI Agent phải:

Xác định mâu thuẫn.
Giải thích impact.
Xác định tài liệu nào cần được cập nhật.
Yêu cầu người phát triển phê duyệt nếu thay đổi ảnh hưởng đến scope, architecture, database, API hoặc business rule.

Implementation hiện tại không được tự động trở thành source of truth chỉ vì code đã tồn tại.

42. Core Database Principle

Database của hệ thống phải hướng tới:

Simple
   ↓
Clear
   ↓
Consistent
   ↓
Maintainable
   ↓
Testable
   ↓
Scalable when necessary

Không thiết kế Database phức tạp chỉ để thể hiện công nghệ.

Mục tiêu là xây dựng một Database:

Đủ cho phạm vi đồ án.
Dễ hiểu.
Dễ triển khai với PostgreSQL/Supabase.
Dễ sử dụng với Prisma.
Dễ test.
Dễ mở rộng khi feature thực sự cần.
Phù hợp với kiến trúc Backend REST API.

43. CEFR Learning Progress V2 Active Data Contract

V2 builds on `backend/prisma/migrations/20261103000000_add_cefr_learning_path_v1/migration.sql` through the additive forward migration `backend/prisma/migrations/20261112000000_add_cefr_learning_progress_v2/migration.sql`. The approved feature source is `7a212108c7ae63294ce43c97dffe6bb1270a7a84`.

### 43.1 Enums

- `CEFR_LEARNING_PASS_STATUS`: `ACTIVE`, `INVALIDATED`, `COMPLETED`.
- `LEARNING_SESSION_SCOPE`: `SET`, `GLOBAL`; existing and ordinary sessions default to `SET`.
- `CEFR_LEARNING_EVIDENCE_SOURCE`: `NORMAL_REVEALED`, `SRS_AGAIN`, `SRS_HARD`, `SRS_GOOD`, `SRS_EASY`.

### 43.2 CEFR_LEARNING_PASS

One row represents one backend-owned full pass attempt for one USER and exact Set identity. It has a UUID primary key, required `user_id`, nullable current `vocabulary_set_id` using `ON DELETE SET NULL`, immutable `set_id_snapshot`, required `create_operation_id`, positive `snapshot_size`, lifecycle status/timestamps, and nullable terminal `completion_event_id`. Lifecycle checks enforce compatible ACTIVE, INVALIDATED, and COMPLETED timestamps.

USER-scoped unique creation/completion operation identities provide replay boundaries. Partial unique indexes allow at most one ACTIVE and one COMPLETED pass for `(user_id, set_id_snapshot)`; invalidated attempts may remain as narrowly scoped retry history. Historical scalar Set identity survives deletion without making inaccessible content readable.

### 43.3 CEFR_LEARNING_PASS_ITEM

Each row stores an immutable Vocabulary UUID and zero-based position for the ordered full-pass snapshot. There is deliberately no Vocabulary foreign key. Unique `(pass_id, vocabulary_id)` and `(pass_id, position)` constraints enforce exact coverage and order.

V2 adds the canonical nullable first-credit tuple: `first_credit_source`, unique `first_credit_event_id`, `first_credit_session_id`, and `first_credit_accepted_at`. A check requires all four values to be null or all four to be present. The source session foreign key uses `ON DELETE RESTRICT`; the event UUID is unique across pass items and the session identity is indexed. Application writes never replace an existing tuple. Session event/receipt rows remain the source event record, while this tuple answers whether the exact pass item is credited.

### 43.4 CEFR_LEARNING_PATH_STATE

One optional row per USER stores `highest_unlocked_level` (`A1`–`C1`) and nullable `path_completed_at`. Absence means initial A1 entitlement and no terminal completion; reads do not create a row. Updates only advance entitlement. Current required/completed counts are projections, not stored percentages.

### 43.5 LEARNING_SESSION extension

`LEARNING_SESSION.scope` is required and defaults to `SET`; `cefr_learning_pass_id` is nullable; `set_id_snapshot` is nullable only for a valid global session.

- `SET` requires a non-null Set snapshot.
- `GLOBAL` requires mode `SRS`, null current/snapshot Set identities, and no pass relation.
- A pass relation requires `SET` scope and mode `NORMAL` or `SRS`.
- Existing 1–10 snapshot size, evidence, lifecycle, expiry, operation identity, receipt/revision, XP, and Streak constraints remain active.
- The optional pass foreign key uses `ON DELETE RESTRICT` and is indexed.

### 43.6 Migration and compatibility boundary

The V2 migration validates the complete USER/pass/Set/session/Vocabulary identity chain, then backfills only exact accepted V1 pass-linked `NORMAL_REVEALED` evidence. Multiple valid candidates use earliest acceptance time and event UUID as the deterministic tie-break. Missing, foreign, malformed, ambiguous, or temporally invalid evidence aborts instead of fabricating credit.

The migration does not infer evidence from Learning Progress, ordinary/GLOBAL SRS, Quiz, Speaking, XP, Streak, Daily Goal, or client storage. It does not change pass status, completion events/timestamps, `highest_unlocked_level`, or `path_completed_at`; a fully backfilled active pass may become ready but still requires explicit USER confirmation.

Ephemeral PostgreSQL run [`43402432992`](https://github.com/Hau-2251220056/EngLish-Vocabulary/actions/runs/43402432992) passed 7/7 fail-closed offline guards and 6/6 PostgreSQL integration tests, including migration, constraints, lifecycle, first-credit concurrency, boundary sizes, and cleanup. Acceptance-gap run [`43678604817`](https://github.com/Hau-2251220056/EngLish-Vocabulary/actions/runs/43678604817) additionally passed one focused Quiz non-credit integration test against guarded ephemeral PostgreSQL. These runs do not represent a Main, Preview, or Production migration or deployment.

## 44. LOGIN_ABUSE_STATE (SEC-01)

`LOGIN_ABUSE_STATE` is bounded shared security state keyed by the composite HMAC-SHA-256 pair `(identifier_key, source_key)`. It stores `failure_count` (constrained to 1-5), `last_failed_at`, nullable `blocked_until`, and `updated_at`; it has no USER foreign key so unknown and existing identifiers receive equivalent handling. Raw email, client address and password values are never persisted. The composite primary key supports one serialized state per identifier/source pair, and `updated_at` is indexed for bounded maintenance. The forward-only migration creates only this table, check constraint and index; it does not rewrite existing data.
```

## 45 LEARNER_NOTIFICATION (Notification V1)

One inbox row per `(user_id, type, event_key)`, with UUID primary key, USER
foreign key (cascade on account deletion), JSON object payload, occurrence and
creation timestamps, and nullable read timestamp. The enum contains
`STREAK_INTERRUPTED`, `STREAK_MILESTONE`, `VOCABULARY_MILESTONE`, and
`REVIEW_DUE`. The legacy payloads are `{ lost_streak_days }` (or `{}` for
historical rows or unavailable lengths), `{ days }`, and `{ started }`.
The inbox index is
`(user_id, occurred_at DESC, id DESC)`. The SQL migration maintains the partial
unread index on `(user_id, occurred_at DESC)` and check constraints.

The original inbox migration is explicitly transactional. It enables RLS without a
public policy and revokes direct PUBLIC, anon and authenticated privileges where
those roles exist. Confirm the existing Prisma runtime role can operate on the
table before enabling the feature in TEST. The migration updates no existing
application rows.

`20261129000000_add_review_due_notification` only adds `REVIEW_DUE` to the
existing enum. It was applied on guarded TEST in Prompt 357. Apply it before
deploying backend code that writes this value, and retain the enum value on
code rollback. Learning Progress library scope needs no migration.

`REVIEW_DUE` reuses the existing unique key with an `Asia/Ho_Chi_Minh`
`YYYY-MM-DD` event key. A visible row stores a positive `due_count`.
Resolution sets `resolved: true` in the payload, and a positive count later
that day replaces the payload to restore visibility. These updates preserve
the row ID, occurrence timestamp, creation timestamp and read timestamp.
Resolved and prior-day rows remain stored.

Prompt 320 authorized execution on Supabase TEST only. Read-only preflight
confirmed 16 successful migrations, with Google Authentication applied and
only Notification V1 pending. The approved SQL matched SHA-256
`A92F879DA8AD852A5A0D57E230FA7F846ADAE9434F74B2C1E64354E48A72AE73`
and retained explicit transaction boundaries. The Prisma schema diff reported
the five previously approved HD-33 differences and an additional default
difference on `GOOGLE_AUTH_CHALLENGE.created_at` beyond the expected
notification DDL. The Google migration source and current Prisma schema both
specify UTC. Prompt 320-R verified the catalog default
`(CURRENT_TIMESTAMP AT TIME ZONE 'UTC'::text)` on a
`timestamp(3) without time zone NOT NULL` column. Both expressions used
`timezone(text, timestamp with time zone)` and returned the same UTC value
under the UTC and Asia/Ho_Chi_Minh session settings in one read-only
transaction. HD-58 approves only this sixth difference, alongside the five
existing HD-33 exceptions.

Prompt 320-R2 verified TEST project `afyqslnhjiykkjogaqpy` and captured a
fresh PostgreSQL custom-format backup before deployment.
`pg_dump` and `pg_restore --list` both exited 0. The archive contains 704
inventory entries and is 707,306 bytes. Its SHA-256 is
`4EAC6D9239FEF0F1730A32C4E6DF7540BF3314C03FC2DB05BF86F2498F627E17`.
Archive path:
`F:\ELVocab\Backups\Prompt320-R2_TEST_20261127T020048Z_e534818a\ELVocab_TEST_afyqslnhjiykkjogaqpy_20261127T020048Z_e534818a.dump`.
Archive validation checked inventory and readability. Restore was outside scope.

Guarded `prisma migrate deploy` ran once and exited 0. The ledger contains
17 successful migrations and the preceding 16 entries matched their baseline.
The empty Notification table, three enum values, column types and nullability,
check constraints, cascading USER foreign key, unique event index, inbox
index and partial unread index matched the approved SQL. The TEST Prisma role
`postgres` owns the table and has DML access. RLS is enabled without FORCE or
policies. PUBLIC, anon and authenticated have no table grants. Repeatable-read
counts and SHA-256 row fingerprints matched across all 21 existing application
tables immediately after deploy and after exact-ID fixture cleanup. The final
aggregate baseline fingerprint was
`17AAF283A130F04987E25EDC5F1C78C6A9DF29E959F9C68ADF77BF663AC1AF1F`.

### Guarded local TEST startup for Notification V1

In a PowerShell window for the backend, use the fixed TEST activation instant
`2026-11-27T00:00:00.000Z`. The cutoff is scoped to the local process.

```powershell
Set-Location -LiteralPath 'F:\English Vocabulary\backend'
$env:NOTIFICATIONS_ACTIVATED_AT = '2026-11-27T00:00:00.000Z'
$guardedStartup = @'
import { configureTestEnvironment } from "./test/helpers/test-environment.js";
import { PrismaClient } from "./src/generated/prisma/client.ts";
import { createApp } from "./src/create-app.js";
let prisma;
try {
  const ref = "afyqslnhjiykkjogaqpy";
  const { databaseUrl } = configureTestEnvironment({ requireReset: false });
  const target = new URL(databaseUrl);
  const user = decodeURIComponent(target.username);
  const sessionPooler = /^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(target.hostname)
    && user === "postgres." + ref;
  const direct = target.hostname === "db." + ref + ".supabase.co" && user === "postgres";
  const allowed = new Set(["sslmode", "schema", "connection_limit", "connect_timeout", "pool_timeout", "socket_timeout"]);
  if ((!sessionPooler && !direct) || target.port !== "5432" || target.pathname !== "/postgres"
    || !/^postgres(?:ql)?:$/.test(target.protocol) || !target.password || target.hash
    || ![null, "public"].includes(target.searchParams.get("schema"))
    || [...target.searchParams.keys()].some(key => !allowed.has(key))) throw new Error("Invalid TEST target");
  prisma = new PrismaClient({ datasourceUrl: databaseUrl });
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '8s'");
    const [identity] = await tx.$queryRawUnsafe(
      "SELECT current_database() AS db, current_user::text AS role, current_setting('transaction_read_only') AS ro");
    if (identity.db !== "postgres" || identity.role !== "postgres" || identity.ro !== "on") {
      throw new Error("Unexpected TEST identity");
    }
  }, { maxWait: 8000, timeout: 12000 });
  const server = createApp({ prisma }).listen(5000, "127.0.0.1", () =>
    console.log("ELVocab TEST backend ready at http://127.0.0.1:5000"));
  server.on("error", async () => {
    console.error("TEST backend startup failed.");
    await prisma.$disconnect().catch(() => {});
    process.exitCode = 1;
  });
} catch {
  console.error("Guarded TEST startup failed.");
  if (prisma) await prisma.$disconnect().catch(() => {});
  process.exitCode = 1;
}
'@
$guardedStartup | node --env-file=.env.test --input-type=module -
```

After the TEST backend reports ready, start the frontend in a separate
PowerShell window and open `http://127.0.0.1:5173`.

```powershell
Set-Location -LiteralPath 'F:\English Vocabulary\frontend'
$env:API_PROXY_TARGET = 'http://127.0.0.1:5000'
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Only the latest 90 days by `occurred_at` are visible or eligible for read
mutations. Older rows retain their deduplication keys. Vocabulary thresholds
derive from the Nth surviving Progress row by `created_at, id`. Deleting older
Progress can shift inferred crossing times for unsent milestones. An existing
milestone key prevents repeating a threshold. V1 keeps no historical vocabulary
ledger.

### Google Authentication hardening and combined Production migration evidence

HD-61 approves exactly five Production drift exceptions from Prompt 325-R2.
Keep the `created_at` defaults on `CEFR_LEARNING_PASS`,
`CEFR_LEARNING_PATH_STATE`, `LEARNING_SESSION` and `STREAK_DAY`. The catalog's
`(CURRENT_TIMESTAMP AT TIME ZONE 'UTC'::text)` is semantically equivalent to
the Prisma declaration. Both forms returned the same value under UTC and
Asia/Ho_Chi_Minh for the same transaction timestamp. Keep the PostgreSQL-truncated
`LEARNING_SESSION_SRS_RECEIPT_session_item_id_accepted_revision_` index name.
Prisma proposes `LEARNING_SESSION_SRS_RECEIPT_session_item_id_accepted_revis_idx`.
The catalog index is a valid non-unique B-tree on
`(session_item_id, accepted_revision)` with the intended ordering and operator
classes. HD-33 and HD-58 remain separate TEST decisions.

HD-62 enables RLS without FORCE or policies on `AUTH_IDENTITY` and
`GOOGLE_AUTH_CHALLENGE` and revokes all table privileges from PUBLIC, anon,
authenticated and service_role on these two tables. Ownership and Prisma
runtime access are preserved. Global defaults, schema ACLs, Storage,
Notification and other tables are outside this change.

Prompt 325-R3 verified the exact migration and an injected pre-COMMIT failure
on isolated PostgreSQL. Rollback restored the prior RLS and ACL state and
preserved synthetic rows. Disposable resources were removed. Guarded TEST
`prisma migrate deploy` exited 0 on its single attempt and advanced the ledger
from 17 to 18 successful migrations. Catalog and SET ROLE checks confirmed
the expected table and column access and the retained Prisma owner privileges.
Fingerprints for all 22 application tables, unrelated ACLs, and the auth
constraint and index definitions matched after apply and synthetic cleanup.
Cleanup removed two fixture users, one identity, three sessions and three
remaining challenges by exact ID. The expired fixture challenge was removed
by the challenge cleanup exercised in the test. Zero fixture residue remained.

The fresh TEST custom archive had 713 entries and 712,180 bytes. Both
`pg_dump` and `pg_restore --list` exited 0. SHA-256:
`34F28E199B7129DFB91F5A032F661F62D8567E38105069B5B3ADCFC76B7FE3F2`.
The archive is
`F:\ELVocab\Backups\Prompt325-R3_TEST_20261127T050216Z_5116caca\ELVocab_TEST_afyqslnhjiykkjogaqpy_20261127T050216Z_5116caca.dump`.
Restore was **NOT TESTED**.

Prompt 325-R5 verified the Production session pooler for project
`cmkhnvsgrjcnorcztapb`, the historical ledger, exactly the approved HD-61
drift, and the hashes of the actual LF execution copies. One guarded
`prisma migrate deploy` exited 0 and applied these three transactional
migrations in order:

1. `20261126010000_add_google_authentication`
   (`F1A868F288C8FCF9C6B9F67B70BD39A7C0B5296307C7B2EC3DB3029D71500004`).
2. `20261127010000_add_learner_notifications`
   (`A92F879DA8AD852A5A0D57E230FA7F846ADAE9434F74B2C1E64354E48A72AE73`).
3. `20261127020000_harden_google_auth_tables`
   (`C8776D0EF12B6BC7F8911E6787F67978675CB907F89F88278156B5EF13664154`).

The fresh Production custom archive had 655,921 bytes and 560 entries.
`pg_dump` and `pg_restore --list` both exited 0. SHA-256:
`7C33CDA0CE37C7D5557318D2EC12AFF362F090DFF415000680601B9F26775097`.
The archive is
`F:\ELVocab\Backups\Prompt325-R5_Production_20261127T060420Z_81113ebe\ELVocab_Production_cmkhnvsgrjcnorcztapb_20261127T060420Z_81113ebe.dump`.
Restore remains **NOT TESTED**.

The ledger reached 18 successful migrations. Post-migration catalog checks
verified nullable `USER.password_hash`, the new schema and ACLs, and
fingerprints of all 19 pre-existing application tables. Unrelated schema and
ACLs matched. The Data API setting was HUMAN-confirmed OFF and automatic
exposure of new tables remains unverified.

Prompt 327 independently rechecked Production in a read-only transaction.
The ledger remained at 18 successful migrations with zero unresolved.
Both auth tables retained RLS without FORCE or policies. PUBLIC, anon,
authenticated and service_role had no effective table or column privileges
on them, including the checked role-inheritance paths. The Prisma owner
retained its required privileges. Notification retained its approved RLS
and schema. Its `service_role` privileges remain `MAINTAIN`, `REFERENCES`,
`TRIGGER` and `TRUNCATE` under the approved Notification migration.
The aggregate check found one valid Google-only USER linked since the release
and no duplicate or orphan identities. Checks for dangling session, set
membership, Progress, learning, XP, Streak and CEFR item references returned
zero. These are post-release consistency checks, separate from the pre-release
fingerprint comparison.

Prompt 327 verified the saved Production cutoff
`2026-11-27T06:15:00.000Z` (13:15 Asia/Ho_Chi_Minh) and the corresponding
key in deployment metadata. The effective runtime value remains unverified.
The read-only snapshot found zero stored notifications and zero eligible
projected events at that cutoff. HD-64 defers Production verification of
pagination, read actions and read persistence until real events appear.
