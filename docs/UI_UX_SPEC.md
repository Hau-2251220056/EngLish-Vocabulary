# UI_UX_SPEC.md

# 1. Document Purpose

This document defines the UI/UX requirements for the English Vocabulary Learning System.

The purpose is to provide a single source of truth for designing the user interface and user experience before frontend implementation.

The design should be:

- Modern
- Clean
- Educational
- Friendly
- Professional
- Easy to use
- Responsive
- Suitable for an English vocabulary learning platform

The UI/UX must follow the project's approved scope.

Do not invent additional features that are not defined in this document or other project documentation.

# 2. Product Overview

The system is an English vocabulary learning platform.

The main goal is to help users:

- Learn English vocabulary.
- Practice vocabulary through interactive exercises.
- Track their learning progress.
- Build learning habits.
- Create and manage personal vocabulary sets.
- Share vocabulary-related content with the community.

The system has two authenticated roles:

- User
- Admin

Guest users are unauthenticated visitors.

Guest users can access public content and authentication-related pages.

SEC-01 keeps the existing Login form and accessible inline `role="alert"` treatment. The first two failed attempts retain the generic invalid-credentials message. The third and fourth failures state the bounded number of attempts remaining without confirming account existence. A five-minute source-scoped block provides clear retry guidance rounded to a bounded minute value. The form remains keyboard operable, preserves submitted email locally through the current form state, never displays the password, and permits a fresh submission after the pending request settles.

User accounts can learn vocabulary, manage personal vocabulary sets, participate in the community, and track learning progress.

Admins manage users, topics, vocabulary data, vocabulary sets, achievements, and community content.

# 3. Design Direction

## 3.1 Visual Style

Use a:

**Modern Educational SaaS**

design style.

The interface should feel:

- Clean
- Bright
- Friendly
- Trustworthy
- Motivating
- Professional

Avoid:

- Childish visual styles
- Excessive animations
- Excessive gradients
- Excessive gamification
- Overly complicated layouts
- Visual clutter

## 3.2 Design Principles

Follow these principles:

1. Clarity first
2. Simple navigation
3. Strong visual hierarchy
4. Consistent components
5. Clear feedback
6. Accessible interactions
7. Responsive design
8. Minimal cognitive load
9. Encourage learning progress
10. Keep important actions obvious

## 3.3 Frontend Styling Convention

Prefer Tailwind utilities for all supported styling concerns. Use custom CSS only for semantic theme variables, complex animations/background effects, unsupported selectors/states, browser-specific behavior, or cases where utilities materially reduce clarity.

# 4. Information Architecture

The application should be organized into the following main areas:

```text
Guest

│
├── Landing Page
├── Login
├── Register
├── Public Vocabulary Sets
└── Vocabulary Set Detail


User

│
├── Dashboard
├── Learn Vocabulary
│   ├── Flashcard
│   ├── Pronunciation Practice
│   ├── Multiple Choice Quiz
│   └── Quiz Result
│
├── Progress
├── Achievements
│
├── Vocabulary Sets
│   ├── My Sets
│   ├── Public / Shared Sets
│   ├── Create Set
│   └── Edit Set
│
├── Community
│   ├── Post List
│   ├── Post Detail
│   └── Create Post
│
├── Profile
└── Settings


Admin

│
├── Admin Dashboard
├── User Management
├── Topic Management
├── Vocabulary Management
├── Vocabulary Set Management
├── Achievement Management
└── Community Management

```

Vocabulary Set Detail is a shared screen that may be accessed by Guest and authenticated users according to the system's access rules.

5. Global Layout
5.1 Desktop Layout

The application should use a modern dashboard layout.

For authenticated users:

The approved shared authenticated layout contains:

- Header.
- Primary Sidebar navigation.
- Main Content rendered by the matched nested route through React Router `<Outlet />`.
- Shared authenticated Footer.

Header responsibilities:

- Display ELVocab branding/logo.
- Display authenticated account identity on the right using an avatar, or a default avatar when no avatar is available, plus the backend-provided `display_name`.
- ADMIN context may be displayed as non-interactive context; it does not add an Admin feature or replace backend authorization.
- Logout is not a primary Header action.

Sidebar responsibilities:

- Remain the primary authenticated navigation on desktop.
- Contain Logout using the existing Authentication behavior.
- Show only routes/features that are implemented and approved.
- Do not render placeholder routes or menu items for future features.

Main Content responsibilities:

- Render route-owned content through the shared route outlet.
- Remain separate from User Dashboard or other feature-specific business content.

Footer responsibilities:

- Display only `© 2026 ELVocab` in V1.
- Remain visually secondary and contain no unapproved links.
- Remain visible in compact form on mobile.

The existing Authentication `AuthenticatedShell` must be reused and extended. The application must not create a second authenticated shell.

Unknown frontend routes render a standalone, full-viewport **404 — Không tìm thấy trang** view after authentication validation. It uses a soft sky, white, mint and peach gradient, a dominant responsive 404 number, the approved heading and description, and only **Về trang chủ**; it has no application Header, Navbar, Sidebar, panel, decorative icon or illustration. The action leads to the public landing page for guests and Dashboard for authenticated USER and ADMIN. The page preserves authentication loading/recovery without exposing protected route content and does not replace `/api/*` responses. The frontend SPA fallback can serve `index.html` with HTTP 200 while React renders this Not Found view; this is not a server-level HTTP 404.

The following diagram is an information-architecture illustration. Search, Profile and future navigation items are not part of the App Layout foundation until their routes/features are separately implemented and approved.

┌─────────────────────────────────────────────────────┐
│ ELVocab                  Account Identity           │
├──────────────┬──────────────────────────────────────┤
│              │                                      │
│ Sidebar      │           Main Content               │
│              │                                      │
│ Dashboard    │                                      │
│ Learn        │                                      │
│ Progress     │                                      │
│ Vocabulary   │                                      │
│ Community    │                                      │
│ Achievement  │                                      │
│              │                                      │
│ Profile      │                                      │
│ Settings     │                                      │
│              │                                      │
└──────────────┴──────────────────────────────────────┘

The sidebar should remain visually simple. Only implemented and approved destinations may be shown.

The active navigation item must be clearly highlighted.

5.2 Tablet and Mobile Layout

On tablet and mobile devices:

The persistent desktop Sidebar becomes collapsible/drawer navigation.

Do not use bottom navigation.

Main content uses full available width.

The authenticated Footer remains visible in compact form.

Cards should stack vertically.

Buttons should remain easy to tap.

Avoid horizontal scrolling whenever possible.

6. Design System
6.1 Color System

Use a professional educational color palette.

Define:

Primary
Primary Hover
Secondary
Background
Surface
Text Primary
Text Secondary
Border
Success
Warning
Error
Info

The exact colors can be selected during Figma design.

The color system must remain consistent throughout the application.

6.2 Typography

Use a modern sans-serif font.

Recommended hierarchy:

Display
H1
H2
H3
Body Large
Body
Body Small
Caption
Button

Typography should provide clear hierarchy without excessive font sizes.

6.3 Spacing

Use a consistent spacing system.

Recommended base unit:

4px
8px
12px
16px
24px
32px
48px
64px

Avoid arbitrary spacing values whenever possible.

6.4 Border Radius

Use consistent rounded corners.

Suggested:

Small: 8px
Medium: 12px
Large: 16px
Extra Large: 20px

Do not overuse extremely rounded elements.

6.5 Shadows

Use subtle shadows.

Cards should feel elevated without looking heavy.

Avoid strong or excessive shadows.

7. Global Components

The design system should include reusable components.

Required components:

Button
Icon Button
Input
Textarea
Select
Checkbox
Radio
Search Input
Avatar
Badge
Tag
Card
Modal
Drawer
Dropdown
Tooltip
Toast
Alert
Tabs
Pagination
Breadcrumb
Navbar
Sidebar
Mobile Navigation
Loading Spinner
Skeleton Loader
Empty State
Error State
Confirmation Dialog
8. Global UI States

Every important page and component should consider:

Default
Loading
Empty
Error
Success
Disabled

For learning activities additionally support:

Correct
Incorrect
Completed
Reward

The UI must clearly communicate what happened after every important user action.

9. Guest Screens
9.1 Landing Page

Purpose:

Introduce the platform and encourage users to start learning.

Required sections:

Hero section
Sticky public Navbar with section navigation and Authentication actions
Browser-style static product demonstration, clearly identified as non-user data
Six-card overview of implemented learning capabilities
Three-step How It Works section
Call-to-action
Footer

Landing Page V1 uses Vietnamese UI and the existing ELVocab logo. Its feature copy may describe public Set discovery, Flashcard, SRS, the active four-choice English-to-Vietnamese Quiz, browser speech-recognition practice, Learning Progress, XP, Level and Streak. It must not claim acoustic pronunciation scoring, unsupported Quiz types, unavailable analytics, Achievement or Community functionality, fabricated user statistics, guaranteed learning outcomes or an unverified public domain.

The public Navbar contains only **Tính năng**, **Cách hoạt động**, **Đăng nhập** and **Bắt đầu miễn phí**. It has no obsolete **Đánh giá** destination. Testimonials and a StatsBar are not part of Landing Page V1.

Guest `/` renders Landing Page V1. Authenticated USER and ADMIN actors visiting `/` retain the existing redirect to `/dashboard`. The Landing Page public Navbar and Footer remain separate from `AuthenticatedShell`.

This Footer belongs to the public Landing Page. It is separate from the shared authenticated Footer defined in Global Layout.

Primary actions:

Start Learning
Login
Register
9.2 Login

Elements:

Email
Password
Show/hide password
Login button
Link to Register
Validation messages
Error state
9.3 Register

Elements:

Username
Email
Password
Confirm Password
Register button
Link to Login
Validation messages
9.4 Public Vocabulary Sets — Legacy Draft (superseded for V1)

The remaining legacy content in sections 9.4–9.5 is retained as future-product context only. The active Vocabulary Set V1 public behavior is defined in section 11.5. Discovery V1 is defined in `docs/specs/DISCOVERY_V1_SPEC.md` and is limited to public System Sets using existing Topic-scoped contracts; this legacy text does not authorize public User Sets, Community sharing, creator/social attribution, server-side pagination or server-side search. Its approved client-side pagination is limited to nine filtered Sets per page. Learning, Quiz and copy entry remain governed by their later approved contracts.

Purpose:

Allow guests to discover publicly available vocabulary sets.

Public vocabulary sets include:

System-created vocabulary sets
User-created vocabulary sets shared through the Community according to the system's sharing rules

Elements:

Page title
Search
Topic filters
Vocabulary set cards
Pagination
Empty state
9.5 Vocabulary Set Detail

Display:

Set name
Description
Topic
Number of vocabulary words
Vocabulary preview
Creator information
Start Learning button
Copy Set button when copying is permitted

The page must clearly distinguish between:

System-created vocabulary sets
User-created vocabulary sets shared through the Community

Copy Set is available only when the vocabulary set is accessible for copying according to the system's sharing rules.

Copied vocabulary sets become private sets owned by the copying user.

9.6 Public Topic Listing and Detail (Topic V1)

Guest and authenticated users can view Topic metadata through public Topic list and detail routes.

Listing elements:

Page title
Client-side search
Topic name
Optional description
Loading state
Empty state
Error state

Detail displays Topic metadata only. An empty Topic remains visible. Topic V1 does not display Vocabulary Set cards, Vocabulary Set counts, visibility/access information, learning progress, XP or streak effects.

10. User Screens
10.1 Dashboard

Dashboard V1 is the authenticated landing at `/dashboard`. It reuses the existing `AuthenticatedShell`; it does not redesign the Header, Sidebar, Main Content, Footer, scrolling or mobile drawer.

For `USER`, the production Dashboard is a concise read-only overview composed from Authentication identity, persisted Learning Progress, owned private Vocabulary Sets, Streak, CEFR Learning Path, and global-review summary. Its functional hierarchy is:

1. one page heading and a personalized greeting from authenticated `display_name`;
2. a compact learning snapshot containing exactly total started, `LEARNING` and `LEARNED`;
3. the exact private Set count and at most three Set summaries in existing server order;
4. independently loaded CEFR recommendation and global-review action;
5. quick navigation to Topics, My Sets and detailed Learning Progress.

Each Set preview may show its real name, optional description and Item count. Set management/detail navigation remains available, while Learn is shown only when `item_count > 0`. Preview order must not be described as recent, recommended or in progress.

Progress, My Sets, Streak, CEFR path, and global review load independently. Each data-backed section provides an accessible initial loading state, its own valid empty/completed state and a safe scoped error/retry state with duplicate-pending and stale-response protection. Failure of one section leaves successful sibling content usable.

At the Dashboard V1 checkpoint, authenticated `ADMIN` kept `/dashboard` as a neutral safe landing and did not trigger USER-only Progress, My Sets, Streak, CEFR path, or global-review requests. The later Admin UI V2 contract in section 11 supersedes only that historical neutral-landing presentation: ADMIN now receives a dedicated content-management Dashboard while the USER-only request boundary remains unchanged. Guest access continues to use the existing protected-route redirect behavior.

The page must use semantic headings, native controls, visible focus, textual meaning independent of color, appropriate live/status/alert semantics, predictable retry focus, existing touch-target conventions and reduced-motion support. Desktop, tablet and mobile layouts must have no horizontal overflow and must preserve the current App Layout behavior.

A dedicated HUMAN UI/UX Design Checkpoint is mandatory after the role-safe functional foundation and before production Dashboard UI implementation. This active contract defines function and states, not final pixel-level composition.

Dashboard does not display conceptual `NEW`, raw `NEEDS_REVIEW` as a queue, Topic percentages, recency recommendations, Daily Goal, achievements, activity/history, Quiz/Pronunciation metrics, charts or fake data. CEFR recommendation and global-review due state come only from their active Backend reads. XP & Level V1 adds one compact authenticated-USER summary inside the existing Progress section: current Level, total XP and a text-plus-progress indication toward the backend-provided next threshold. Zero XP is valid success data. At Level 15 it renders `Level 15 — MAX`, no next target, and a complete/MAX state without implying XP stops. Frontend computes only bounded presentation width from backend bounds; it does not contain authoritative Level, CEFR, recommendation, or SRS calculations.

Dashboard V3 refines the authenticated USER presentation while preserving those authority boundaries. The document owns Dashboard vertical scrolling; the Dashboard route releases the desktop App Shell and Main Content height/overflow constraints that otherwise create an inner main scroller. Other authenticated routes keep their existing scrolling model, the fixed desktop sidebar may still scroll internally when navigation accessibility requires it, and the later ADMIN Dashboard uses the separate Admin UI V2 composition defined in section 11. The document scrollbar uses the ELVocab blue treatment where supported and remains usable with browser fallback styling.

The USER page keeps its two-line greeting and four authoritative statistic cards in desktop order: Level, Streak, Total XP and Personal Sets. Their surfaces use distinct blue, orange, cyan and emerald treatments. The XP ring remains a presentation of backend-provided bounds. The Streak flame remains gray when `completed_today` is false and orange-red when it is true; no reset control is present.

After the statistics, desktop uses two balanced columns: **Gợi ý tiếp theo** beside **Từ cần ôn**, followed by **Lộ trình CEFR** beside **Bộ từ nổi bật**. Narrow layouts stack each row. **Gợi ý tiếp theo** consumes only the additive backend `next_suggestion`, never the RESUME-first `recommendation`. The backend selects the first nonempty, incomplete public Set at the highest unlocked CEFR level in curriculum order after excluding active CEFR-pass Sets and unexpired active Set-scoped NORMAL/SRS session Sets. The action is always `START`; no candidate produces `next_suggestion: null` with `NO_ELIGIBLE_NEXT_SET`. Global review sessions have no authoritative Set snapshot, so V3 does not infer reviewed Set identities from global due words or global session cards.

**Từ cần ôn** continues to display the backend global `due_count`, including its truthful zero-due state, and links to Review Center without creating a review session. **Lộ trình CEFR** continues to show only A1, A2, B1, B2 and C1 with backend-owned unlock and completion state. **Bộ từ nổi bật** composes the existing complete public catalog and uses the Discovery convention of the first three nonempty Sets in source order. It displays only persisted Set title, Topic, Set CEFR and item count, links to public Set detail, labels a known locked CEFR level, and does not claim popularity, ranking or recommendation semantics.

Streak V1 adds a separate compact USER region headed **Chuỗi học tập**, loaded from the authenticated Streak read without redesigning Progress/XP/Level or My Sets. Success shows an accessible **Chuỗi hiện tại N ngày** value plus textual state: completed today, positive-but-pending today, or zero/broken and ready to restart. Loading is an announced `status` with reduced-motion-safe skeleton. A first-load failure is an `alert` and never appears as successful zero data. A refresh failure may retain the last value but must label it as potentially stale. Refresh/retry controls have explicit accessible names; failed retry restores focus to retry, while successful retry moves focus to the section heading. ADMIN retains the neutral Dashboard and makes no USER Progress, XP or Streak request.

The Streak region is read-only, responsive without horizontal overflow and communicates state without color alone. It does not add a weekly calendar, longest-Streak value, history/analytics, Daily Goal or another Dashboard endpoint. Gate ST-6 evidence covered Chromium with mocked APIs and equivalent-CSS-viewport 200% probes; no manual screen-reader session or real authenticated Backend was exercised by that focused gate.

10.2 Learn Vocabulary

Purpose:

Entry point for vocabulary learning.

Display available vocabulary sets.

Each set card should contain:

Set name
Topic
Word count
Learning progress
Start / Continue button
10.3 Flashcard

Purpose:

Help users learn and remember new vocabulary.

A flashcard should display:

Front:

English word or learning prompt

Back:

Vietnamese meaning
Part of speech
Example sentence
Contextual meaning
Pronunciation information if available

Pronunciation:

A speaker icon should be displayed inside the flashcard when pronunciation audio is available.

The user can press the speaker button to listen to the model pronunciation.

Stored audio and native browser TTS share one playback lifecycle. Moving to another card, switching mode, finishing a batch, or leaving the page cancels obsolete playback without showing a false error; callbacks from an earlier card cannot update the current card. Genuine playback failure remains a non-blocking status, and browsers without usable playback support must not prevent the learner from continuing the session.

The flashcard should only provide model pronunciation playback.

User speech recognition and transient transcript feedback belong to the separate Speaking Practice activity.

Actions:

Show Answer
Previous
Next
Finish

The interaction should feel focused and distraction-free.

10.4 Pronunciation Practice

Purpose:

Allow users to practice pronouncing vocabulary words and receive pronunciation feedback.

The Pronunciation Practice activity is separate from the Flashcard activity.

The USER-only Focus Mode activity at `/pronunciation/vocabulary-sets/:setId` displays:

Vocabulary word
IPA pronunciation
Model pronunciation button
Speak/Stop button
Starting, listening and finalizing announcements
Transcript-classification result
Feedback
Retry button

Example flow:

Display vocabulary word
        ↓
Listen to model pronunciation
        ↓
Press microphone button
        ↓
User pronounces the word
        ↓
Browser recognition supplies transcript candidates
        ↓
Display transcript-classification feedback
        ↓
Retry if needed

UI states include Loading, Ready, Disclosure, Unsupported/Insecure Context, Starting, Listening, Finalizing, Result, Inconclusive, Recoverable Error, Inaccessible/Empty, Cancelling and session-only Completed.

Example:

┌──────────────────────────────┐
│       Pronunciation          │
│                              │
│           work               │
│          /wɜːrk/             │
│                              │
│             🔊               │
│      Listen to model         │
│                              │
│             🎙️               │
│      Practice speaking       │
│                              │
│     [ Press to start ]       │
└──────────────────────────────┘

Ready, Starting, Listening and Finalizing do not show generic visible feedback panels. Starting/Listening/Finalizing retain concise screen-reader-only polite announcements. Listening uses the CSS-only waveform inside the Stop button and respects reduced motion.

Permission, service-availability and supported capability failures use concise recovery copy plus an explicit text-only **Xem hướng dẫn** action; spontaneous no-speech and network failures do not show permission guidance. The action opens an accessible, user-invoked modal whose initial iPhone/iPad Chrome, iPhone/iPad Safari, Android or desktop guidance follows the detected environment and remains manually switchable. Guidance distinguishes microphone permission from speech-recognition/service availability and never claims that Safari must appear in the iOS Speech Recognition list. `audio-capture` retains unavailable-device guidance. Explicit Stop without a usable result returns to Ready without an assessment, including stop-induced `no-speech`/`aborted` event ordering; an eligible delayed final result is still accepted, while natural no-speech and genuine permission, service or network failures remain visible.

The regular Speaking Practice screen does not show the former large **Trước khi dùng micro** disclosure card. A compact **Quyền riêng tư** control is anchored in the right side of the Focus Mode header, separate from the left-side Back/Set-name and **Luyện nói** badge group, and keeps the truthful browser/vendor processing and ELVocab storage boundaries available. The header wraps safely at narrow widths and long Set names truncate without colliding with the privacy action. First microphone use still requires an explicit, compact in-context acknowledgement before recognition starts; it is session-only, is not persisted as consent, and does not activate the microphone automatically.

Speaking uses one primary card rather than a nested result card. READY shows only the target, phonetic and Listen/Speak controls on white with a subtle sky border/glow; it does not render redundant initial-status copy. LISTENING uses a pale sky background, brighter sky border and soft sky glow while announcing the state without shifting the visible layout. `PRIMARY_MATCH` uses a pale mint background, bright green border and soft green glow. Definite `NO_MATCH` is visually distinct with a pale coral-pink background, rose border/glow, circle-x icon and readable red feedback; it does not diagnose pronunciation quality. Uncertain `ALTERNATIVE_MATCH` and `INCONCLUSIVE` retain pale amber background, amber border/glow and warning semantics. Technical permission/service errors remain distinct blue issue states. Every visible result also includes an icon and concise text, so color is never the sole signal. A safe primary transcript appears as neutrally colored small comparison text rather than a separate card; alternatives, confidence, native errors and acoustic scores are not displayed. State colors transition over 250ms without changing layout, and reduced-motion preference removes that transition. After a terminal result, the main Speak control becomes **Nói lại** and reuses the existing retry operation; no separate **Thử nói lại** action is shown.

10.5 Quiz V1 Run

Quiz V1 is a USER-only, Set-scoped flow at `/quiz/vocabulary-sets/:setId`. It starts the sole `MULTIPLE_CHOICE` mode directly and presents every eligible current ordered Set Item once.

Quiz entry actions appear only on currently accessible, non-empty public System Sets or owned private Sets. There is no standalone Quiz catalog, Guest route or ADMIN Quiz page.

Quiz uses the authenticated USER Focus Mode shared with Flashcard: the normal authenticated Header, Sidebar and Footer are absent while the existing authentication and USER route guards remain active. A compact top bar shows a back control with the current Set name and the restart action. Back navigation resolves only to that Set's public or owned Set Detail route and never to Dashboard, the My Sets list or unrelated browser history.

The page must provide accessible loading, empty, safe error/retry, question-changed, stale Progress conflict, pending, answered and completion states. Submission controls prevent duplicate answers while pending and do not permit immediate re-answer after an accepted result.

Same-tab resume may use a Quiz-owned `sessionStorage` namespace. Stored state is reconciled against a fresh authorized question payload and cleared by Quiz-owned handling when logout/session invalidation is observed.

10.6 Quiz Question Types

`MULTIPLE_CHOICE` shows the English word and primary-Meaning part of speech, followed by exactly four Vietnamese choice cards. One radio choice may be selected before explicit submission. Enabled cards and buttons use pointer cursors, visible focus and at least 44px touch targets. Feedback and focus move to the authoritative result after grading; the pre-answer UI never identifies the correct choice.

The selected opaque choice submits to the Backend for authoritative correctness. After acceptance, the correct choice and any wrong selected choice receive distinct visual treatment plus accessible labels; neutral unselected choices remain unchanged. The correct choice is never identified before acceptance.

10.7 Transient Quiz Completion

After one accepted answer for every question, display only current-run total, correct and incorrect counts, plus approved restart/return actions. An accepted newly committed positive reward shows the shared success Toast with the Backend-confirmed `+N XP` amount only when `xp_earned > 0` and `replayed === false`; the answer feedback does not duplicate that XP indicator. Zero/replay/failed/restored-session responses do not show a reward Toast, and reward feedback is never stored. A session-aware terminal response may announce the authoritative current Streak; the frontend does not infer an increment and failure/revisit without a corresponding response cannot invent one. Quiz does not display or imply durable score, accuracy/history, persistent XP history, Daily Goal, Achievement, SRS/review queue or Pronunciation outcome.

The production Quiz composition, focus transitions, responsive arrangement and exact visual hierarchy require the mandatory HUMAN UI/UX Design Checkpoint before final frontend implementation. Keyboard operation, visible focus, screen-reader feedback, reduced motion and no horizontal overflow are required across desktop, tablet and mobile.

10.8 Learning Progress

Display:

Total vocabulary learned
Learning accuracy
Learning activity
Progress by vocabulary set
Current learning progress
Current streak
XP progress

Use charts or visual progress indicators where useful.

Do not create overly complex analytics.

10.9 Achievements

Display achievements using cards.

Each achievement should contain:

Icon
Name
Description
Progress
Locked / Unlocked state
Date earned if available

Example categories:

Learning milestones
Streak milestones
Practice milestones
10.10 Vocabulary Sets — Legacy Draft (superseded for V1)

The remaining legacy content in sections 10.10–10.12 is retained for future Community/Learning work only. Vocabulary Set V1 USER behavior is defined in section 11.5 and is limited to private My Sets plus copying a System Set.

Tabs:

My Sets
Public / Shared Sets

My Sets should display:

Set name
Word count
Visibility
Created date
Edit
Delete
Start Learning

Public / Shared Sets should display vocabulary sets accessible to the user according to the system's sharing rules.

Users must clearly understand which sets they own.

User-created vocabulary sets are private by default and cannot be directly changed to public visibility.

Vocabulary sets can be shared through the Community according to the system's sharing rules.

10.11 Create Vocabulary Set

Fields:

Set name
Description
Topic
Vocabulary words

Each vocabulary item may contain:

English word
Vietnamese meaning
Part of speech
Example sentence
Context
Pronunciation information

User-created vocabulary sets are private by default.

Actions:

Add word
Remove word
Save
Cancel

The form should provide clear validation.

10.12 Edit Vocabulary Set

Reuse the Create Vocabulary Set design.

Only the owner or authorized system role may edit the set.

Clearly show:

Existing vocabulary
Add vocabulary
Remove vocabulary
Save changes
Cancel

User-created vocabulary sets remain private and are not directly converted to public sets through this screen.

### 10.12.1 Personal Vocabulary Set Detail V1

`/my/vocabulary-sets/:setId` is an authenticated USER-only, owner-scoped learning hub. My Sets cards expose one **Xem** CTA to this route, including empty Sets; the retired separate **Chi tiết** CTA and direct card-to-Flashcard behavior are not used.

The compact header shows only **← Bộ từ của tôi** and the authoritative Set name. Description, standalone count and Set management actions are not rendered here. Set-level **Chỉnh sửa** and **Xóa bộ từ** live in the shared kebab menu on each My Sets card; the existing metadata modal remains centered and contains only **Tên bộ từ** and **Mô tả**—no Topic or membership controls.

Three real activities are shown as compact learning tiles: **Thẻ ghi nhớ**, **Quiz** and **Luyện nói**. For non-empty Sets they link to `/learn/vocabulary-sets/:setId`, `/quiz/vocabulary-sets/:setId` and `/pronunciation/vocabulary-sets/:setId`, preserving the exact Set ID and validated public/private Set Detail return path. Speaking uses a distinct teal border and icon treatment while Flashcard and Quiz retain their established accents. On narrow Personal and Public Set Detail viewports the shared cards use two columns in source order, placing Speaking in the lower-left cell; secondary descriptions may be hidden to keep the cards compact. For empty Sets all three cards remain visible but disabled with **Thêm từ vựng để bắt đầu**; vocabulary management remains usable. No fake progress, pronunciation score or analytics is rendered.

The section title is **Từ vựng trong bộ (N)** with its authoritative ordered-item count. The ordered Vocabulary presentation uses desktop columns **Từ vựng / Phiên âm / Từ loại / Nghĩa / Ví dụ / Thao tác** and mobile fields **Từ vựng / Nghĩa / Thao tác**. It uses the same ten-item client-side pagination convention as Public Set Detail, retains Set Item order, preserves the current valid page after additions and clamps after removals. Missing read-projection data is shown truthfully without fallback. Canonical Vocabulary exposes **Gỡ khỏi bộ**; owner-private Vocabulary exposes **Chỉnh sửa** and **Gỡ khỏi bộ** through the shared kebab-menu pattern. Removal deletes membership only and preserves Vocabulary and Learning Progress. Manual reorder is deferred.

**Thêm từ vựng** opens one centered modal (approximately 640–720px desktop, safe mobile margins), not a drawer. Its search input and icon-only search action share one row. It searches canonical plus owner-private exact identities through the scoped picker. Same-spelling distinct IDs remain separate. Existing selection appends through complete ordered Set PATCH. **Tạo từ mới** changes step inside the same modal and reuses atomic Set-scoped private creation; no nested modal is opened. Private Vocabulary forms use the approved part-of-speech select while preserving the existing string data contract.

The page distinguishes loading, retryable error, safe inaccessible/not-found, empty and scoped mutation states. Dialogs manage initial/restored focus, Escape/backdrop/cancel, pending dismissal protection and safe inline errors. Controls use semantic buttons/links, visible focus and appropriate 44px touch targets; table/list behavior remains meaningful at responsive reductions, respects reduced motion and has no horizontal overflow.

Confirmed vocabulary add/create/update/remove mutations use the shared React-Toastify notification surface with a visible auto-dismiss progress bar. Routine success is brief; important errors remain readable longer. Field/form errors that require correction stay inline, destructive confirmation remains, and duplicate/pending guards prevent repeated success notifications.

10.13 Community

Community v1 contains:

Posts
Comments
Vocabulary Set Sharing

Do not include:

Likes
Followers
Friends
Direct messages
Chat
Leaderboards
Competitive ranking

The community page should contain:

Post list
Search
Create Post button
Post cards
Author
Created time
Comments count
10.14 Post Detail

Display:

Post title
Author
Created time
Post content
Shared vocabulary set if applicable
Comments
Comment input

Users should be able to participate in discussions through comments.

10.15 Create Post

Fields:

Title
Content
Optional vocabulary set

Actions:

Publish
Cancel

Provide validation and clear success/error feedback.

10.16 Profile

Display:

Avatar
Username
Basic profile information
Level
XP
Streak
Achievement summary
Vocabulary set summary

Keep the profile simple.

10.17 Settings

Settings should focus only on necessary account and learning preferences.

Sections:

Account
Password
Learning Preferences
Daily Goal

Daily Goal allows the user to configure their target XP per day.

The default goal is 50 XP/day.

Allowed values and detailed business rules are defined by the project's business rules and should not be changed at the UI/UX stage.

11. Admin Screens
11.1 Admin Dashboard

Admin UI V2 uses a navy sidebar, cyan/sky accents, white content surfaces and a bright workspace. Its primary destinations are `/dashboard`, `/admin/topics`, `/admin/vocabulary`, `/admin/vocabulary-sets` and `/admin/users`; `/admin/vocabulary-sets/:setId` is reached from a System Set card and is not a separate sidebar destination. Desktop uses the persistent sidebar. Tablet and mobile use the existing accessible drawer with background locking, keyboard containment, Escape dismissal and trigger-focus restoration.

The ADMIN Dashboard displays four real-data KPI cards: Topic count, canonical Vocabulary count, System Set count and the single leading A1–C1 CEFR level when one exists. It also provides an A1–C1 System Set donut, Topic/System Set distribution bars and working management shortcuts. Topic, Vocabulary and System Set resources load independently with scoped loading, empty, error and retry states. It must not call USER-only Dashboard endpoints, invent statistics, use localStorage CRUD or expose C2 as part of the active A1–C1 curriculum visualization.

11.2 User Management

`/admin/users` is read-only. It provides server-side name/email search, exact USER/ADMIN role filtering, ten-account pages, result ranges and a read-only account-detail dialog. The table may display only the approved Admin fields: display name, email, role, account status/date metadata and Current Streak. It provides no create, edit, delete, lock, role-change or password-reset action.

For Current Streak, a USER displays an authoritative non-negative integer: a positive value uses an orange flame and zero uses a neutral flame. ADMIN displays an em dash because learner streak does not apply. A missing or invalid USER value is explicitly **Không khả dụng** and must not be coerced to zero. Raw streak history is never displayed.

11.2.1 Shared Admin management behavior

Topic Management, Vocabulary Bank, System Set Management, System Set Detail and User Management reuse the Admin shell, toolbar, table/card, badge, state, dialog, toast and pagination conventions. Dialogs use native modal semantics, accessible names, Escape/backdrop dismissal where allowed, visible focus and focus restoration. Mutations prevent duplicate pending actions and report success through the shared Admin toast; destructive actions require confirmation.

Accepted client or server page sizes are:

| Surface | Page size |
|---|---:|
| Topics | 10 |
| Vocabulary Bank | 10 |
| System Sets | 6 |
| Set Detail | 10 |
| Users | 10 |

The shared pagination footer remains visible for a populated single-page result, reports the exact visible range and total, and disables unavailable Previous/Next actions. Search or filter changes reset to page 1; a reduced result set clamps to its last valid page.

Vocabulary Bank keeps Vocabulary and Pronunciation in separate columns, shows the first ordered Vietnamese Meaning summary with its POS/CEFR, and loads the complete aggregate before View/Edit. All Meanings and nested Examples remain available in detail/edit and survive a fresh list reload.

System Set Detail paginates only the visible projection of one complete ordered draft. Add, remove, discard and save operate on the complete draft rather than the current page. Cross-page movement updates global order and sends the complete ordered membership on save. While search is active, reordering is disabled (HD-01) so filtered adjacency cannot be mistaken for global adjacency. The final Set item cannot be removed. Dirty internal-link navigation and explicit discard use the shared unsaved-change confirmation flow; browser Back/Forward retains its documented technical limitation.

All Admin management surfaces provide meaningful loading, empty, error and retry states, keyboard-operable controls, responsive containment and no unintended page overflow. The Bright & Clean design does not introduce violet, purple, indigo or blue-purple as an Admin primary accent.

11.3 Topic Management

Admin can manage system topics used to organize vocabulary sets.

Display:

Topic list
Search
Topic details

Topic V1 displays metadata only; real Vocabulary Set count is deferred.

Actions:

Create
Edit
Delete
View

Use confirmation dialogs for destructive operations.

Topic V1 management additionally requires create/edit form validation, loading/empty/error/success states, accessible labelled controls and a delete confirmation with action, consequence, cancel and confirm choices. An ADMIN-only navigation entry is shown only with the implemented management route in the existing authenticated App Layout; frontend route guarding is UX, while backend ADMIN authorization remains authoritative.

11.4 Vocabulary Management

Vocabulary V1 is an ADMIN-only `/admin/vocabulary` route inside the existing authenticated App Layout. It has no Guest/USER Vocabulary catalog, public route or USER sidebar entry.

Display and actions:

- Unpaginated Vocabulary summary list with client-side word search; no server-side filter or pagination.
- Complete Vocabulary detail with nested Meanings and each Meaning's Examples.
- Create, edit, view and delete a Vocabulary aggregate.
- Optional phonetic/pronunciation URL metadata, one-or-more Meaning editors and zero-or-more Example editors per Meaning.

Before edit, the UI loads the complete aggregate rather than editing a list summary. A save containing `meanings` sends the complete desired Meaning collection and the complete desired Example collection for every retained Meaning; visible remove controls intentionally omit owned children from replacement data. The UI prevents removing the final Meaning.

Provide accessible loading, empty, validation, duplicate-word, not-found, authorization and safe server-error states. Delete confirmation identifies the Vocabulary and owned Meanings/Examples, provides cancel/confirm controls, prevents duplicate submission and restores focus appropriately. Existing dashboard, logout, mobile drawer, Topic routes and Topic management remain unchanged.
11.5 Vocabulary Set V1

Vocabulary Set V1 provides separate public System Set, USER private Set and ADMIN System management flows. It did not itself add a standalone USER Vocabulary catalog, full Vocabulary detail page, public User Set/community sharing screen or learning action. Flashcard / Learning V1 may add only its approved authenticated USER learning entry while preserving these Set-management boundaries.

#### Public Topic-based System Sets

Guest and authenticated visitors can open dedicated Topic-scoped System Set discovery and public System Set detail routes. Topic V1 list/detail remain metadata-only and do not embed Set counts or collections.

- Discovery shows public System Set summaries for one Topic, client-side Set-name search, loading, empty, safe error and not-found states.
- Detail shows Set/Topic metadata and ordered Item selection metadata only: Vocabulary word and optional phonetic, never Meaning, Example or CEFR data.
- An authenticated USER sees optional Copy plus the existing direct Flashcard and Quiz entries for an eligible non-empty public Set. A Guest receives a route to authenticate and cannot start authenticated learning while unauthenticated.

#### Discovery V1 — Set-first catalog

`/topics` is the Set-first **Khám phá bộ từ** landing for public System Sets. It composes the complete catalog from `GET /api/topics` plus concurrent Topic-scoped Set reads, withholds partial results on any required failure, and enables presentation controls only after complete readiness. Authenticated USER and ADMIN actors remain inside the App Shell; Guest browsing remains public; ADMIN is browse-only.

The compact page begins with a visual **Bộ từ nổi bật** preview followed by a wider mini filter sidebar and the normal catalog. In every environment, the preview uses the first 3 Sets from the complete catalog in existing source order. It remains independent of filters, has no ranking/curation semantics and is not represented as popularity or recommendation data. The sidebar provides Set name/description search, exact single-Topic radio filtering, CEFR, result count and reset. Only the viewport-bounded Topic-options region scrolls as Topic count grows; search and its always-rendered reset action, the Topic heading, CEFR and result count remain stable. Reset is disabled only at the all-default state and otherwise clears every filter plus pagination. Search/filter/reset is client-side, makes no new request and provides no sorting, server-side search or server-side pagination.

The normal catalog uses three compact columns where width permits and nine Sets per client-side page (normally three rows on desktop). Featured IDs are removed before normal search/filter and pagination; controls reset page 1, clamping remains safe and page changes make no request. Cards render persisted Set covers when available and use the deterministic Topic fallback when absent or broken; Topic badge overlays the cover, title/count share one row, description clamps to two lines, and left-aligned **Lưu**/**Xem** text actions use Lucide icons. Violet-heavy treatment is not used.

A successful USER copy navigates to the independent private copy and records best-effort current-tab **Đã lưu** feedback without disabling later intentional copies. That session hint may survive a same-tab reload, but the current API exposes no source-copy relationship, so a fresh session/reload cannot derive authoritative account-level saved-source recognition. Public Set Detail matches the Personal Set Detail visual family: authenticated USER may enter Flashcard, Quiz or Speaking Practice directly, keep the independent whole-Set Save action, and use a per-row **+ Thêm** action to save one canonical word into an existing personal Set. The row action opens one accessible destination picker at a time, requires explicit **Thêm vào bộ từ** confirmation, preserves selection for duplicate/error retry, returns focus on close, and uses a centered desktop/tablet modal plus a viewport-safe mobile sheet. The vocabulary table responds to its own available content width: compact mode shows **Từ vựng**, **Nghĩa**, and an icon-only USER action; expanded mode additionally shows **Phiên âm**, **Ví dụ**, and the full **+ Thêm** label. Guest and ADMIN tables omit the action column entirely. It never marks a row globally saved because one canonical word may belong to multiple personal Sets. An empty destination list links to the existing My Sets creation flow. Guest receives the existing login prompt and no mutation control; ADMIN remains browse-only.

Discovery preserves labelled native controls, keyboard/focus behavior, live states and no horizontal overflow at `375`, `390`, `768`, `820`, `1366` and `1536`. It provides exact client-side Set CEFR filtering over the complete loaded catalog. Community-shared USER Sets, creator/social attribution, sorting, production featured ranking, server-side global search/pagination and authoritative persistent saved-source recognition remain deferred.

#### USER My Sets and Editor

Inside the existing authenticated App Layout, USER navigation exposes My Sets only with implemented routes. A USER can list/search/view/create/edit/delete only owned private Sets and may retain an empty draft.

- Personal Set Create/Edit uses a responsive metadata modal with labelled name, optional Set CEFR, description, external HTTPS cover URL, upload preview, replace/remove and a concise public-image warning. Desktop uses a compact two-column layout without normal-state internal scrolling; constrained screens collapse safely.
- USER create/update requests do not own Vocabulary membership and contain neither Topic nor Item fields. The modal has no Topic loading dependency or selector, Vocabulary picker, selected-Vocabulary collection, or add/remove/reorder controls.
- Vocabulary membership management belongs to the dedicated Personal Set Detail V1, not the Create/Edit modal. Set Detail provides the approved flows to add existing Vocabulary, create private Vocabulary, edit owner-private Vocabulary, and remove Set membership.
- Copy success opens the independent private copy. Loading, validation, safe mutation/network error, pending, empty and delete-confirmation states are required.
- Successful personal Set creation, editing and deletion use the existing top-right notification toast with concise action-specific text; the toast auto-dismisses. Cover-upload and cleanup failures retain persistent, actionable feedback, and a failed Set mutation never shows a success toast.

#### ADMIN System Set Management

`/admin/vocabulary-sets` is inside the existing `ProtectedRoute`, `AdminRoute` and `AuthenticatedShell`; its navigation appears only to ADMIN users. ADMIN can list/search/view/create/edit/delete System Sets. The System Set editor requires Set CEFR, supports external/uploaded cover preview and management, and retains add/remove/reorder membership behavior. Canonical Vocabulary search opens from the separate `+ Thêm từ vựng` dialog instead of remaining inline. It uses a human-readable Topic selector mapped internally to `topic_id` and must prevent save with no Topic or zero Items. Raw Topic UUID entry is never exposed.

My Sets and Discovery cards render persisted cover URLs with `object-fit: cover`, clipped rounded cover bounds, and deterministic fallback on absent/broken images. Public and Personal Set Detail intentionally do not duplicate the cover in their headers. Cover actions expose preview, replace, remove, Cancel, pending/error/retry states; uploaded/external covers are publicly readable, so forms warn users not to upload private or sensitive images.

All Set screens preserve current dashboard, logout, mobile drawer, Topic routes/management and Vocabulary management. Forms use associated labels/errors; dialogs restore focus and block duplicate pending actions; ADMIN ordered Item controls remain keyboard-accessible and responsive at existing breakpoints.
11.6 Achievement Management

Admin can manage system achievement definitions.

Display:

Achievement name
Description
Icon
Achievement condition
Status

Actions:

Create
Edit
Delete
View

Achievement definitions are managed by the system administrator.

User achievement progress is generated by the learning system.

Use confirmation dialogs for destructive operations.

11.7 Community Management

Admin can review and manage community content.

Display:

Posts
Comments
Content details

Actions:

View
Delete post
Delete comment

Provide clear actions for content management.

Do not introduce a separate Moderator role.

12. Learning Experience

The learning experience is the most important part of the product.

The interface should minimize distractions.

During learning:

Keep the main question visually dominant.
Keep controls simple.
Show progress through the session.
Provide immediate feedback.
Clearly distinguish correct and incorrect answers.
Show only progress and outcomes approved for the current learning feature; XP and achievements remain deferred unless separately approved.
Avoid unnecessary navigation.
12.1 Learning Session Header

Display:

Vocabulary Set
Question 5 / 10
Progress

Optional:

XP indicator
Streak indicator
12.2 Correct Answer

Use:

Positive visual feedback
Clear success message
Continue button

Do not use excessive animations.

12.3 Incorrect Answer

Use:

Clear error indication
Character-level feedback when applicable
Correct answer after submission when appropriate
Continue / Retry action

### 12.3.1 Personal Vocabulary V1 — Active Incremental UX Contract

PV-08 implements the following behavior inside the existing owned private Set editor. PV-09 verifies Learning, Flashcard, Progress and TTS compatibility; Quiz compatibility remains a later task:

- Owned-private-Set search returns matching canonical and session-owner private Vocabulary, including zero-membership private Vocabulary.
- Results expose word, relevant `part_of_speech`, primary/relevant Vietnamese meaning and System/Private source indication so same-headword identities remain distinguishable.
- Search is reuse-first, but USER may reuse an exact identity or intentionally create another regardless of spelling matches.
- Selection/add state is keyed by exact `vocabulary_id`; distinct same-spelling IDs may coexist while the same exact ID cannot repeat.
- The editor exposes approved private aggregate create/update fields but no `pronunciation_url` or server-managed identity/ownership fields.
- Editing a reused private identity communicates that every Set referencing the exact ID observes updated content; final warning styling remains a UI decision.
- Membership removal is labelled **Remove from Set** and never implies permanent Vocabulary deletion.
- Zero-membership recovery occurs through the picker; no Personal Vocabulary Library is introduced.
- Loading, empty, validation, pending, safe error/retry, keyboard, focus and responsive states remain required.
- ADMIN System Set editing uses explicit canonical-only capability and exposes no private create/edit behavior.

Flashcard and the active Multiple Choice Quiz present the `part_of_speech` corresponding to the displayed Meaning, consume the exact Set Item Vocabulary, and never substitute content by spelling. Private Vocabulary may use existing native TTS with its exact word and does not borrow canonical pronunciation/content. Broad redesign remains out of scope.

PV-09 verification found the existing Learning path compatible as-is: Set-based authorization, position-ordered exact-ID traversal, deterministic primary Meaning selection with POS/Vietnamese presentation, `(user_id, vocabulary_id)` Progress, per-card pronunciation URL, and native TTS fallback all already preserve Personal Vocabulary identity. No Learning/Flashcard/Progress/TTS production correction or redesign was required. PV-09 is HUMAN approved.

Historical PV-10 evidence (superseded by the active Multiple Choice Quiz contract) found the former `VI_TO_ENGLISH` and `UNSCRAMBLE_WORD` modes compatible with Personal Vocabulary exact identity and Progress behavior. The identity findings remain valid; those two modes are no longer active.

PV-11 closure verification combines the existing affected real-stack regressions with six focused Personal Vocabulary browser scenarios. Together they cover atomic create/double-submit, exact-ID reuse/edit/removal/zero-membership recovery and Progress preservation, same-word coexistence and cross-user concealment, System Set rejection/copy behavior, Flashcard exact content/POS/TTS, and the Quiz identity paths active at that time. The approved contract requires this consolidated scenario matrix, not one monolithic browser journey. TASK-PV-01 through TASK-PV-11 are `COMPLETE — HUMAN APPROVED`; Personal Vocabulary V1 is `DONE — HUMAN APPROVED`. Integration into `dev` has not yet occurred.

### 12.4 Flashcard / Learning V1 Active UX Contract

The V1 route is `/learn/vocabulary-sets/:setId` under the existing `ProtectedRoute`, `AuthenticatedShell` and `UserRoute`. On this route only, the shell provides a dedicated full-viewport Focus Mode without the normal authenticated Header, Sidebar or Footer; all other authenticated routes retain the normal App Layout. Only an authenticated USER can enter from a public System Set or an owned private Set. Guest follows the existing login path; ADMIN and non-owners receive the existing safe route/API behavior.

The USER traverses current Set Items in explicit `position` order. One two-faced card is shown at a time. Its front emphasizes the Vocabulary word, optional phonetic, an icon-only pronunciation control and a safe clickable/Space-enabled reveal surface; there is no separate visible reveal button. Reveal focuses on one deterministic primary Meaning: lowest CEFR in `A1 → A2 → B1 → B2 → C1 → C2` order, with ties and null CEFR resolved by the payload's existing deterministic `created_at`, then `id`, order. The back shows word, phonetic, part of speech, CEFR, primary Vietnamese meaning, optional context and only the first Example in deterministic payload order. The backend still returns the complete Vocabulary aggregate; the one-Example rule is presentation-only and V1 adds no persisted primary field.

Reveal, navigation and audio playback do not update progress. The compact header defaults to **Ôn tập SRS** and provides **Ôn tập thường** as the second segment. NORMAL preserves equal **Thẻ trước**/**Thẻ sau** controls and never submits progress. SRS has no Previous/Next path; after reveal its back face shows **Lại**, **Khó**, **Tốt**, and **Dễ**. Only a successful backend rating response advances or requeues the card. Pending submission disables duplicate actions; retry reuses the inconclusive current event ID/revision, and a progress conflict refreshes/reconciles safely.

The original Flashcard/SRS V1 stored no server Learning Session. Streak V1 supersedes that historical boundary for qualifying NORMAL, SRS and Quiz groups: Backend now owns durable session UUID, immutable 1–10-item snapshot, evidence, lifecycle, seven-day expiry and completion. Frontend versioned same-tab state still owns only recovery/presentation concerns such as mode, cursor and queue display. It is non-authoritative, keyed by USER/Set/session identities, reconciles against Backend state and clears only its Learning-owned namespace on logout/session invalidation.

Reload resumes a valid same-tab run. Restart requires confirmation, clears only transient run state and never resets durable progress. SRS completion occurs only when every fixed-session item is resolved by `HARD`, `GOOD` or `EASY`; `AGAIN` remains unresolved and requeues once after three other presentations when possible, otherwise at queue end. NORMAL has no assessment completion semantics.

Pronunciation prefers stored `pronunciation_url`; when absent, supported browsers may use native English `speechSynthesis`. Front-to-back reveal begins playback concurrently, playback failure never blocks reveal or progress, Back-to-front flip does not replay audio, and the speaker remains independently keyboard-operable without flipping the card.

Required states include accessible loading, empty, not-found, stale-item, event/audio failure, progress-conflict and pending feedback. The final UI must provide semantic headings/groups, keyboard-operable flip/outcome/navigation/restart controls, managed focus, `status`/`alert` announcements as appropriate, a 500ms two-way flip with reduced-motion override, responsive no-overflow Focus Mode and safe overflow fallback for abnormal content/short viewports.

The HUMAN-approved repo-native checkpoint is recorded in `docs/FLASHCARD_LEARNING_V1_UI_UX_CHECKPOINT.md`. It defines card front/back, primary-Meaning hierarchy, run header, external assessment controls, all state transitions, focus/keyboard map, reduced motion and mobile/desktop behavior. Final UI implementation must remain within that checkpoint.

The original SRS V1 closure did not add gamification, and the later XP & Level V1 extension added only Backend-confirmed non-replay XP feedback. Streak V1 subsequently adds authoritative qualifying-session completion without changing those XP rules: `AGAIN` stays unresolved, the final accepted `HARD`/`GOOD`/`EASY` may complete the SRS snapshot, and only a terminal response may announce Streak. NORMAL remains zero-XP. Achievement, Daily Goal, FSRS/SM-2, analytics/history, Community and AI remain outside this boundary.

For all three qualifying modes, the UI must wait for authoritative session readiness before accepting mode-specific keyboard interaction. Completion feedback uses semantic status/live-region content derived from the terminal response and preserves the approved heading-focus behavior. Expired or inaccessible active sessions cannot be locally forced complete; the UI presents safe restart/recovery. Speaking remains a separate transient, read-only activity and never creates a qualifying session.

#### 12.4.1 SRS V1 Rating Preview and Up-to-Date States

This approved SRS extension supersedes section 12.4's two-outcome action wording in SRS mode. On the back face, the four equal-size responsive rating buttons use two visible lines. The primary labels remain **Lại**, **Khó**, **Tốt**, and **Dễ**. The UI maps the backend-provided current-card preview result to exactly: `AGAIN` → **Trong phiên này**, 1 day → **Ngày mai**, 3 days → **1–3 ngày**, 7 days → **1 tuần+**, 14 days → **2 tuần**, and 30 days → **30 ngày**. The frontend must not reproduce or infer the scheduler matrix. Each button's accessible name includes both its primary label and sub-label, and all pending, disabled, focus-visible, responsive and reduced-motion behavior remains available without relying on color alone.

The SRS up-to-date state uses the helper text **Hiện chưa có từ nào đến hạn. Bạn có thể ôn tập thường hoặc quay lại bộ từ.** It exposes only **Ôn tập thường** and **Quay lại bộ từ**; it does not expose **Làm mới SRS**. This server-empty up-to-date state remains distinct from a just-completed client session, where the approved completion summary and restart behavior remain available.

For ordinary STANDARD SRS, an ACTIVE snapshot can coexist with an empty
current due result. Show the up-to-date presentation in that case, including
the current result's next review time when present, **Học thường** and
**Quay lại bộ từ**. Compatible ACTIVE snapshots resume with their original
order, evidence and same-tab AGAIN queue. A completed session shows its
completion summary.

HUMAN-approved Option A (342-HF-B-R2) applies when the current list is nonempty
and an unresolved card from an independent STANDARD snapshot is missing.
Use the existing learning state with **Tiến độ ôn tập đã thay đổi**, the
description **Tiến độ từ vựng của bạn đã được cập nhật. Bạn có thể tiếp tục
ôn tập theo danh sách từ đến hạn mới nhất.**, a primary **Tiếp tục ôn tập**
button and **Quay lại bộ từ**. Keep the primary button disabled while recovery
is pending and announce loading and retryable errors.

On demand, reread the original session and current SRS list. Give completion,
expiry and access results their existing meaning. If the list is empty or the
original becomes compatible, use the corresponding existing presentation.
If the original is still ACTIVE and incompatible, request a new independent
STANDARD session with the existing create API. Keep the original reference
until the new reference is stored durably. Reuse the persisted operation UUID
when retrying the same recovery after a refresh or unknown result. Reload
card content and revisions and check the server-selected snapshot before
enabling ratings. A pending recovery sends no create on page entry, and a
later eligibility change requires another explicit learner action.

Keep unresolved ratings bound to the original session, event, vocabulary,
rating and expected revision. A retry is an explicit learner action and
sends that original request. An old retry does not block ratings in the new
snapshot, even when both snapshots contain the same vocabulary. The Backend
lifecycle stays the same: the original session retains evidence and receipts
and may still accept valid ratings until completion, expiry or loss of access.

#### 12.4.2 Learning Session V1 Active UX Contract

Opening NORMAL Flashcard, SRS Flashcard, Multiple Choice Quiz or Speaking Practice starts or restores that USER/Set/mode automatically; there is no session-selection screen. A batch contains at most 10 distinct Vocabulary IDs. NORMAL, Quiz and Speaking retain the original Backend-authored Set Item order for the full run, including unstarted batches. Set additions wait for **Học lại từ đầu**; removals are reconciled without refill/substitution, and reordering never repeats or skips a valid original ID. SRS keeps its Backend eligibility/order and `AGAIN` queue rather than a full-Set remainder.

Unfinished state resumes at its previous valid exact ID in the same tab. Batch/full-run completion screens persist on re-entry, and no mode advances or restarts because of reload, midnight or inactivity. Continuation/restart remains explicit: NORMAL final-card completion is **Hoàn thành phiên**; Flashcard/Quiz use **Học tiếp N từ**; Quiz retry is **Làm lại nhóm này**; Speaking uses **Luyện tiếp N từ**; full-run restart is **Học lại từ đầu**; SRS continuation is **Ôn tiếp** and **Hoàn thành ôn tập** is status text. `N` is the reconciled next-batch size.

Session state is versioned and isolated by authenticated USER, Set and mode in same-tab `sessionStorage`. If storage is malformed or unavailable, learning remains usable with page-lifetime memory fallback; reload position may then be lost without a disruptive default warning. Restoration never auto-submits a Quiz answer or SRS rating. Completion never claims Mastery and restart never resets durable Learning Progress or scheduling.

Speaking restores only position/lifecycle in a non-listening state. Transcript, alternatives, confidence, recognition output, audio, attempt details and pronunciation scores are not persisted. All changed states retain keyboard operation, visible focus, textual status/error meaning, reduced-motion behavior, responsive wrapping and no horizontal overflow.

### 12.5 Learning Progress View V1 Active UX Contract

Learning Progress View V1 adds `/my/learning-progress` under the existing authenticated App Layout and `UserRoute`, plus a USER-only **Tiến độ học** navigation destination. Guest and ADMIN cannot use the route. This is a read-only view over the completed per-USER/per-Vocabulary progress engine, not Dashboard or a standalone Vocabulary catalog.

The page presents persisted counts for total started, Learning and Learned, plus **Đến hạn ôn hôm nay** from the same backend-authoritative, unique global SRS `due_count` used by Review Center. This fourth card measures due scheduling rather than a mutually exclusive Progress status; eligible Learning words can contribute, and the compatibility-only Needs Review status remains unchanged in backend Progress data. The card distinguishes loading, confirmed zero and independent request failure with retry. Conceptual New is excluded from the persisted Progress counts, and the UI must not present total started as total available Vocabulary or calculate a global completion percentage.

The server-paginated current-state list displays only word, optional phonetic, textual status, review count and last-reviewed time. A status control supports All, Learning, Learned and Needs Review; changing it returns to page 1. Search, client sorting, charts, review actions, recommendations, Topic/Set progress and gamification are deferred.

Required states are accessible loading without premature empty rendering, first-use empty, filtered-empty, safe error with retry, success and pending pagination/filter feedback. Pagination exposes current-page context, disables unavailable or pending actions and prevents stale responses from replacing the latest selection.

The final page must preserve semantic headings/labels, textual status independent of color, native keyboard controls, visible focus, appropriate live regions, reduced motion, mobile touch targets and no horizontal overflow across existing breakpoints. A dedicated HUMAN UI/UX Design Checkpoint is mandatory before production page implementation; this active contract intentionally does not prescribe pixel-level styling.

Viewing or filtering never creates, updates, resets or recommends Learning Progress. Existing Flashcard Focus Mode, sessionStorage run state, event transitions and completion behavior remain unchanged.

13. Gamification UI

Gamification features:

XP
Level
Streak
Daily Goal
Achievements

Gamification should support learning rather than dominate the interface.

Use:

Progress bars
Small reward animations
Achievement cards
Level indicators
Streak indicators
Daily goal progress

Avoid:

Leaderboards
Competitive ranking
Excessive game mechanics
14. Vocabulary Context UX

A vocabulary word may have multiple meanings depending on context.

The UI must avoid presenting all meanings as if they are interchangeable.

When appropriate, display:

Word
Part of Speech
Meaning
Example sentence
Context

Example:

work

verb

Meaning:

làm việc

Example:

I work every day.

Context:

Daily activities
15. Pronunciation UX

Pronunciation is a learning activity, not a quiz type.

The pronunciation experience consists of two distinct interactions:

15.1 Model Pronunciation

The system provides:

Pronunciation text / IPA
Audio button

The audio button is placed inside the Flashcard or Pronunciation Practice screen.

Its purpose is to let users listen to the model pronunciation.

15.2 User Pronunciation Practice

The Pronunciation Practice activity provides:

Microphone button
Listening/finalizing state
Transcript-classification result
Feedback
Retry action

The microphone interaction must be visually distinct from the model pronunciation button.

The UI provides separate semantic Listen and Speak/Stop buttons using Lucide icons. On narrow viewports the actions remain vertically ordered with icon-only Ready controls and explicit Vietnamese accessible names; tablet/desktop retains the approved side-by-side labelled layout. Navigation remains separate below the vocabulary card.

The pronunciation feature should not be presented as a third quiz type.

Action legality comes only from the accepted controller snapshot. First Speak shows a concise disclosure that browser-vendor processing may occur locally or remotely; continuing is explicit and does not promise on-device processing. Recognition starts only from an explicit **Nói** or **Thử nói lại** gesture; Retry immediately starts a fresh attempt without a second **Nói** click. Page load, navigation, rendering and automated retry never start recognition, and no automatic retry loop is permitted.

Terminal focus, Retry recovery, target-change/completion focus, atomic live announcements, 44px touch targets, visible focus and reduced-motion behavior follow the accepted accessibility contract. Exact real-device support remains evidence-based; responsive source/mock coverage is not a claim of mobile recognition compatibility.

16. Responsive Design

The application must support:

Desktop
Tablet
Mobile

Recommended breakpoints can be defined during implementation.

Responsive behavior should include:

Flexible cards
Responsive grids
Collapsible navigation
Stacked forms
Mobile-friendly quiz input
Mobile-friendly flashcards
Accessible touch targets
17. Accessibility

The design should consider:

Sufficient color contrast
Keyboard navigation
Visible focus states
Accessible form labels
Error messages
Clear button labels
Screen-reader-friendly structure

Do not rely on color alone to communicate correctness.

For quiz feedback, combine color with visual indicators or text.

18. Loading / Empty / Error States

Every important data-driven screen must define these states.

Loading

Use:

Skeleton
Spinner
Disabled actions where appropriate

Empty

Example:

No vocabulary sets yet.

Create your first vocabulary set.

Provide a relevant action.

Error

Example:

Something went wrong.

Please try again.

Provide retry action where appropriate.

Success

Use:

Toast
Alert
Inline success message

Avoid unnecessary popups.

19. Important Confirmation States

Destructive actions should require confirmation.

Examples:

Delete vocabulary set?
Delete post?
Delete vocabulary?
Delete topic?
Delete achievement?

Confirmation dialog should clearly show:

Action
Consequence
Cancel
Confirm
20. Figma Design Structure

Create the Figma project with the following pages:

01 - Cover
02 - Design System
03 - Components
04 - Guest
05 - User
06 - Learning
07 - Vocabulary Sets
08 - Community
09 - Admin
10 - Responsive
11 - Prototype

The Design System page should contain:

Colors
Typography
Spacing
Radius
Shadows
Icons

The Components page should contain reusable components and their states.

21. Required Component Variants

At minimum, create variants for:

Button
Primary
Secondary
Outline
Ghost
Danger
Disabled
Loading
Input
Default
Focus
Filled
Error
Disabled
Quiz Answer
Default
Correct
Incorrect
Disabled
Vocabulary Card
Default
Hover
Selected
Completed
Achievement
Locked
Progress
Unlocked
Navigation
Default
Hover
Active
Disabled
22. Prototype Flows

The Figma prototype should demonstrate the most important user journeys.

Flow 1 - Authentication
Landing
   ↓
Register
   ↓
Login
   ↓
Dashboard
Flow 2 - Learn Vocabulary
Dashboard
   ↓
Learn Vocabulary
   ↓
Vocabulary Set
   ↓
Flashcard
   ↓
Pronunciation Practice
   ↓
Quiz
   ↓
Quiz Result
   ↓
Dashboard
Flow 3 - Create Vocabulary Set
Vocabulary Sets
   ↓
Create Set
   ↓
Add Vocabulary
   ↓
Save
   ↓
My Sets
Flow 4 - Community
Community
   ↓
Post Detail
   ↓
Comment
23. UI/UX Scope Control

The design must not introduce features outside the approved project scope.

Do not add:

Payment
Premium plans
Subscription
Friends
Followers
Direct messaging
Chat
Leaderboard
Competitive ranking
Teacher role
Moderator role
Staff role
Complex social reactions
Unapproved AI features

If a new feature is proposed, it must be reviewed before being added to the design.

24. AI Design Instructions

When using an AI design tool such as Figma AI, provide this document as the primary design specification.

The AI must:

Follow the defined screen inventory.
Follow the defined navigation.
Reuse the defined design system.
Maintain consistent components.
Respect the two authenticated roles: User and Admin.
Keep Guest access separate from authenticated User features.
Prioritize the learning experience.
Create responsive layouts.
Include loading, empty, error, success, and disabled states.
Avoid inventing features outside this specification.
Avoid changing business rules.
Ask for clarification when a required design decision is not defined rather than inventing a major feature.
25. Initial Screen Inventory

The initial UI/UX scope contains approximately:

Guest
Landing
Login
Register
Public Vocabulary Sets
Vocabulary Set Detail
User
Dashboard
Learn Vocabulary
Flashcard
Pronunciation Practice
Multiple Choice Quiz
Quiz Result
Learning Progress
Achievements
Vocabulary Sets
Create Vocabulary Set
Edit Vocabulary Set
Community
Post Detail
Create Post
Profile
Settings
Admin
Admin Dashboard
User Management
Topic Management
Vocabulary Management
Vocabulary Set Management
Achievement Management
Community Management

Total initial screens:

29 screens

Some screens such as Vocabulary Set Detail may be shared between Guest and authenticated users and should be implemented as reusable screens where appropriate.

26. Design Completion Criteria

UI/UX is considered complete when:

All required screens are designed.
Navigation between screens is defined.
Design system is established.
Components are reusable.
Responsive layouts are considered.
Loading states are defined.
Empty states are defined.
Error states are defined.
Success states are defined.
Quiz feedback states are defined.
Learning flow is prototyped.
Authentication flow is prototyped.

### Google Authentication — HD-25 through HD-32

Login and Register preserve the existing two-panel Auth composition, form fields,
primary action and Prompt 309 footer. Immediately after the primary submit action,
the form presents a neutral `Hoặc` divider, the official GIS-rendered localized
button, then the existing mode switch. Login requests GIS `signin_with` (Đăng
nhập với Google) and Register requests `signup_with` (Đăng ký với Google), both
with locale `vi` and `logo_alignment: "center"`. Google controls the final
localized wording. One Tap and automatic sign-in are disabled.

Google loading, unavailable, verification failure and account-collision states
remain inside the form flow without clearing typed password-form values or
stacking duplicate errors. A Google operation and password submission cannot run
concurrently. SDK failure leaves password Authentication enabled. Content growth
increases the shared card naturally; neither panel nor form creates nested scroll.
The page alone may scroll, both desktop panels remain equal height, and the footer
follows the card at 1440, 768, 390 and 320 CSS pixels.
Vocabulary Set flow is prototyped.
Community flow is prototyped.
Admin flow is prototyped.
No major feature outside the approved scope is introduced.
27. Primary Goal

The primary goal of the UI/UX is to create a modern, clear, motivating, and easy-to-use English vocabulary learning experience.

The interface should help users focus on learning vocabulary rather than navigating a complicated application.

The design should look professional enough for a graduation thesis project while remaining realistic to implement within the project's available development time.

28. CEFR Learning Progress V2 Active UX Contract

### 28.1 Dashboard learning path

The authenticated USER Dashboard independently loads one CEFR path section. It identifies the highest unlocked A1–C1 level and exposes at most one primary START or RESUME action. Current Learning uses the exact active pass and a concise Backend-authored state; V2 removes the numeric pass fraction and progress bar so encounter credit is not presented as mastery. Earlier unlocked-level incomplete Sets remain available separately and never pull the primary recommendation backward.

The section distinguishes `NO_REQUIRED_SETS`, `EMPTY_REQUIRED_SET`, no eligible recommendation, current all-Sets-complete, and preserved terminal achievement with newly incomplete current curriculum. Terminal achievement text does not imply every current Set remains complete. Private My Sets previews and Discovery Featured content keep their existing meaning.

Next Suggestion remains independent from Current Learning and never duplicates the active pass Set. Path loading, error, retry, and stale-response handling remain section-scoped. Existing Progress, XP/Level, Streak, and My Sets content remains usable when the path source fails. ADMIN retains the neutral Dashboard and makes no USER learning-path or global-review request.

### 28.2 Mixed-mode full Set pass

For a required unlocked public Set, the UI starts or resumes the backend pass before requesting a bounded session. A pristine or partial pass may continue through NORMAL or CEFR-scoped SRS. Each immutable batch contains at most ten items and the UI reconciles authoritative credited/remaining state after accepted events rather than incrementing locally.

NORMAL credits only after the Backend accepts the exact reveal. CEFR-scoped SRS credits after any accepted rating, including `AGAIN`; SRS scheduling/progress and CEFR first-credit remain separately tracked, and the existing SRS queue, scheduler, replay, XP, and Streak behavior remains independent. Flashcard keeps the existing NORMAL/SRS mode switch and shows no SRS–CEFR transition notice card in either mode. While NORMAL first-credit persistence is pending, correctness-sensitive navigation remains guarded; after persistence succeeds, `ArrowLeft`/`ArrowRight` navigation resumes, while `Space` keeps its existing safe card-flip behavior. Exact SRS session resume, explicit full-pass completion, and monotonic CEFR unlock behavior remain unchanged.

Reaching or revealing the final card does not complete the Set. When the Backend returns `PASS_READY_TO_COMPLETE`, the UI shows **Sẵn sàng hoàn thành bộ từ** and enables explicit **Hoàn thành bộ từ**. Accepted final completion shows the refreshed highest unlocked level and terminal-achievement state when applicable. Reload/login recovery reconciles pass and session APIs; client storage remains presentation-only.

Expired/inaccessible batches offer safe recovery and preserve evidence accepted before expiry. A frozen snapshot whose item was removed or became inaccessible shows a restart-required state and an explicit new-snapshot action; it never silently credits the item. Locked direct routes show a textual Backend-derived lock state. A historically completed Set starts a fresh independent NORMAL run without creating another pass or restoring stale completed presentation state. Private/copied Set learning remains outside CEFR credit.

### 28.3 Review Center and focused review routes

The authenticated USER route `/review` is the non-mutating Review Center inside the application shell. Its visible content uses a compact, non-interactive **Cần ôn hôm nay** statistic card and an **Ôn theo bộ từ** section; the page retains an accessible screen-reader heading without restoring the superseded large visible title/subtitle. The statistic card displays the Backend-provided unique global due count but has no **Ôn tất cả** action. Only positive-due Sets are listed in the due Set list. Each Set card preserves its exact Set UUID, displays the authoritative **Bộ từ công khai** or **Bộ từ cá nhân** label and due count, and links through **Ôn tập từ đến hạn** to `/review/sets/:setId`. One short note explains the ten-card due-only batch and explicit continuation for remaining due words.

Review Center loading, error/retry, positive-due and zero-due states never fabricate counts or create a session. `has_review_data: false` uses a soft sky learning state with a book icon, **Bạn chưa có dữ liệu ôn tập**, and **Bắt đầu học** linking to `/topics`. `has_review_data: true` uses a subtle mint state with a time/due icon, neutral **Hiện không có từ đến hạn** wording, and **Tiếp tục học**. A legacy response without `has_review_data` uses a neutral cyan discovery state, the same neutral heading, and **Khám phá bộ từ**; it does not infer learning or review history. Verified unfinished ordinary SET/SRS sessions may still appear in a separate continuation section. The compact statistic is left-aligned and bounded on desktop, full-width on mobile; Set cards wrap long names, retain visible focus/hover states and reflow responsively without public/private grouping sections.

Ordinary application route navigation resets the relevant new-route scroll viewport only for a different `pathname` reached through PUSH or REPLACE. A search-parameter-only or other same-path state update preserves the current scroll position by default, without replacing any explicit page-owned pagination behavior. Mobile/tablet routes and Dashboard use the document viewport; desktop non-Dashboard authenticated routes use `main.authenticated-main`, while focused learning shells retain their own scroll owner. POP leaves native document restoration to the browser and restores recorded nested-owner positions where available. Same-route state changes and hash destinations do not reset scroll, so intentional anchors, learning recovery state, focus management, and reduced-motion behavior remain intact.

The authenticated USER route `/review/global` creates or restores one fixed backend `GLOBAL`/`SRS` snapshot of at most 10 cards in the focused learning shell without the application sidebar/header. It displays resolved/total progress, shared Flashcard presentation, reveal interaction, and the four ratings **Lại**, **Khó**, **Tốt**, and **Dễ**. `AGAIN` requeues; other accepted ratings resolve the item. Pending submissions prevent duplicate actions, and inaccessible/expired/error states provide explicit recovery. Completing the snapshot shows **Hoàn thành phiên ôn tập**; **Ôn tiếp** explicitly requests a fresh Backend eligibility evaluation, and return navigation leads to Review Center.

The dedicated `/review/sets/:setId` route also uses the focused learning shell and the existing SET SRS controller. URL-derived review context forces SRS, hides Normal-mode controls, shows the informational **Ôn tập** badge and returns to `/review`; the standard `/learn/vocabulary-sets/:setId` route preserves its existing focused layout and Normal/SRS behavior without that review-context badge.

Stability & Security V1 Batch 1 separates the actions: **Ôn tập từ đến hạn** opens a persisted `DUE_ONLY` SET/SRS snapshot of at most ten currently due studied cards, and **Ôn tiếp** requests another due-only batch after completion. A distinct **Tiếp tục phiên SRS** action appears for backend-verified unfinished ordinary SET/SRS sessions found in same-tab storage, including when the Set has no current due count. It resumes the original snapshot on the ordinary learning route. Due-only and ordinary session/run keys remain separate; loading, empty and error states must not display unverified cards or counts.

Dashboard independently loads the global-review summary. After a successful summary load, both positive and zero-due states show **Xem ôn tập** linking to `/review`; no navigation alone creates a session. Review failure does not discard sibling Dashboard sections, and ADMIN makes no review-summary request.

### 28.4 Pending NORMAL evidence

While a reveal acknowledgement is pending, the UI announces status accessibly, keeps passive reading/scrolling and safe pronunciation audio available, and blocks only correctness-sensitive evidence-changing navigation, completion, restart, or mode-switch actions. Retry reuses the same operation identity. Success reconciles authoritative pass state immediately; failure keeps the card and restores meaningful focus to the exact retry action. No optimistic credit or arbitrary timer is used.

### 28.5 Accessibility and verification status

Changed flows use semantic headings, textual non-color state, keyboard-operable controls, visible focus, `status`/`alert` announcements, responsive wrapping, touch-sized actions, and existing reduced-motion behavior. Retry remains source-scoped and stale asynchronous responses cannot replace newer state.

Guarded browser run [`43553259145`](https://github.com/Hau-2251220056/EngLish-Vocabulary/actions/runs/43553259145) passed 16/16 selected browser tests: 13 CEFR real-stack cases, two mocked SRS cases, and one global SRS non-credit regression. Acceptance-gap run [`43678604817`](https://github.com/Hau-2251220056/EngLish-Vocabulary/actions/runs/43678604817) passed three deliberately selected mocked browser cases for pending NORMAL, Quiz non-credit, and Speaking non-credit. The Speaking result proves the mocked read-only frontend journey only; it does not claim live microphone/vendor recognition or full real-stack Speaking backend coverage.

## Prompt 302 — release attribution and learning-label clarification

Status: approved local implementation; not released.

- `/data-sources` is an unauthenticated public route. It identifies CEFR-J,
  Octanove, CMUdict and the QA-only use of ipa-dict, states modifications and
  unresolved quality/licensing limits, and offers only the isolated
  Octanove-derived C1 artifact for download.
- The landing footer and public Topics footer expose the attribution route.
  Under **HD-22**, the authenticated learner sidebar does not repeat this
  informational link. Direct authenticated access to `/data-sources` remains
  supported, while the sidebar footer keeps its divider and logout action.
- The normal Explore catalog is ordered by CEFR (`A1` through `C2`), then a
  normalized set name and stable ID. Missing or unsupported levels appear last.
  Filtering happens before sorting and pagination. Featured sets preserve their
  existing source selection and order.
- The shared flashcard completion action reads `Học tiếp` for ordinary set
  learning and `Ôn tiếp` only for review context. Global Review wording remains
  unchanged.
- New interactive targets retain keyboard focus treatment and a minimum
  44-pixel target. The attribution layout must not introduce horizontal overflow
  at supported mobile widths.

Decision boundaries: the public artifact does not include CEFR-J entries or IPA;
its CC BY-SA notice is scoped to Octanove-derived content and does not relicense
the whole application. Human/legal clearance for CEFR-J commercial-use wording,
full human semantic review, and full independent pronunciation verification are
not asserted by this release.

Recorded human decisions:

- **HD-16:** proceed as a temporary non-commercial graduation project while
  recording unresolved CEFR-J permission ambiguity; no written permission or
  Production licensing clearance is claimed.
- **HD-17:** use an isolated 145-record Octanove-derived CC BY-SA 4.0 artifact,
  subject to the redistribution rights of every included field.
- **HD-18:** publish concise Vietnamese attribution with copyright notices,
  source/license links and modification disclosures.
- **HD-19:** include the isolated Octanove artifact only after its scoped
  redistribution checks pass.
- **HD-20:** order Explore results by ascending CEFR with deterministic ties and
  expose C2 in the filter.
- **HD-21:** use context-aware Flashcard completion copy and preserve genuine
  review terminology.

### Prompt 302-R public UI remediation

Prompt 302 manual functional acceptance passed 4/4 for attribution/download,
Explore CEFR ordering, ordinary SRS `Học tiếp`, and review SRS `Ôn tiếp`. Initial
HUMAN visual acceptance of the public data-source header failed; after Prompt
302-R remediation, HUMAN visual acceptance passed 3/3 for the Landing footer,
attribution branding/header/title, and logo/Home navigation. Total HUMAN
acceptance is 7/7.

- The Landing footer contains only `Nguồn dữ liệu & Giấy phép`, `Đăng nhập`, and
  `Đăng ký`. The guest footer no longer advertises Explore; `/topics` and the
  authenticated Explore navigation remain available and unchanged.
- `PublicTopicLayout` uses the same existing ELVocab logo assets as the Landing
  Page. The logo and explicit `Trang chủ` action both navigate deterministically
  to `/`; `Đăng nhập` continues to navigate to `/login`.
- The shared public header uses a compact white surface, neutral text and existing
  sky-blue interaction tokens. The legacy letter-E mark, decorative page icon,
  indigo gradient and purple/indigo public-layout accents are removed.
- `/data-sources` begins directly with a compact page heading and its existing
  introduction. It adds no body-level duplicate Home action and preserves all
  attribution, licensing, quality-limitation and download content.

Automated responsive evidence covers 1440, 768, 390 and 320 CSS pixels without
horizontal overflow. Prompt 302 and Prompt 302-R implementation and HUMAN
acceptance are complete. Prompt 303 integrated the accepted release into `dev`;
CI run `45741320072` and Guarded Integration run `45741320085` passed against
`ed400b29375955d6d823ebb628f2271ef9a52d3d`.

**HD-22:** Prompt 303-R removes `Nguồn dữ liệu & Giấy phép` from the
authenticated learner sidebar because attribution is informational rather than
a primary learning action. The public Landing and Topics footer entry points,
public route, direct authenticated access, attribution content and download stay
unchanged. The earlier feature Preview failure is HUMAN-reported as missing
`API_PROXY_TARGET`; HUMAN confirms Dev Preview already has that variable. Prompt
303-R does not investigate or remediate Preview configuration.

This release does not remediate the separately deferred Flashcard 9/10 issue or
Supabase database-security migration work. Production seed and Production release
remain separately gated. CEFR-J permission ambiguity, ShareAlike completeness and
the existing dataset-quality limitations remain explicitly unresolved.

## Prompt 309 — footer and layout completion

**HD-24:** Normal authenticated learner pages use one shared footer inside the
main content column: `© 2026 ELVocab.` and a `Nguồn dữ liệu` link to
`/data-sources`. It follows short content to the viewport bottom and long content
naturally, is never fixed, and stacks as two centered lines on narrow screens.
The learner sidebar remains focused on learning navigation and does not duplicate
the attribution link.

The learner footer is present on Dashboard, Explore and public set detail while
authenticated, My Sets and its detail, Review Center overview, Learning Progress,
and authenticated Data Sources. It is absent from Flashcard, Global/Set Review,
Quiz, Speaking Practice, every Admin route, and modal surfaces. Account Settings
has no implemented route at this checkpoint; the shared learner shell will own
its footer if that route is introduced through the approved workflow.

Login and Register share a quiet footer outside the authentication card with
`Trang chủ · Nguồn dữ liệu` and the educational-purpose copyright statement.
The existing Landing footer and shared public Topics/Data Sources footer remain
the public implementations; no duplicate public footer or route is introduced.

Automated Prompt 309 evidence covers route visibility, focus/Admin exclusions,
keyboard-accessible links, and 1440/768/390/320 responsive widths. HUMAN visual
approval remains pending; implementation is not marked DONE by this checkpoint.

## Learner notification bell and inbox (HD-52 through HD-57)

Show the bell immediately left of the desktop avatar. Below 1024 CSS px the
bell replaces the header avatar. Keep the brand and navigation toggle, with
identity and Logout available in the existing mobile drawer. Guest, ADMIN and
active learning focus routes do not render the bell.

The 44 px control has an accessible count and red upper-right badge. Hide the
badge for zero or unknown, distinguish unknown in the accessible name, and
display 99+ for higher counts. The non-modal panel anchors below the bell at
approximately 392 px desktop and spans the mobile header with safe insets.
The list fits short content and has a 320 px maximum height, with less space
on short viewports. Only the list scrolls. The heading, unread count,
mark-all and close controls remain
visible. Toggle by bell, close by Escape, outside pointer or close button.
Escape and close restore trigger focus. Opening another header overlay closes
the panel. The close button shows an X without a border or background in its
normal state (HD-57). Its 44 px target and visible keyboard focus are preserved.

Rows display full Vietnamese copy and relative time with standalone icons.
An interruption uses a gray flame and shows **Bạn đã mất chuỗi {n} ngày**
when its payload contains a valid historical length. Older or unavailable
payloads use **Chuỗi học đã gián đoạn**. A streak milestone uses an orange
flame for an active server-evaluated streak and a gray flame otherwise.
Vocabulary milestones use a blue book. Unread rows have a light sky
surface, semibold title and blue dot with accessible unread state.
Opening the panel never marks items read. Selecting an unread milestone or
interruption marks only that row. The review CTA marks an unread reminder
before opening `/review`. Read rows do not issue another mutation.
Mark-all covers unloaded pages and is disabled when the unread count is zero.

The panel loads three rows at a time (HD-56). Near the end of the list, the
next cursor page is appended while the header stays fixed. An underfilled
list also loads the next page. The native scrollbar uses a subtle blue
thumb, and row insets balance with or without a visible scrollbar.
The due-reminder CTA sits opposite its timestamp and can wrap on narrow
screens. Initial loading uses skeletons with unknown count. Empty copy is
**Chưa có thông báo.** and **Các thông báo mới sẽ xuất hiện tại đây.**
Initial failure offers **Thử lại**. Background, pagination and read errors
preserve existing rows and counts with scoped recovery controls. Pending
actions block duplicate requests. No dedicated notification page is added.
Transient toasts, including XP feedback, continue to use the existing toast
system independently of the inbox.

## Leaderboard V1

The learner route `/my/leaderboard` appears as **Bảng xếp hạng** after
**Tiến độ học tập** in the desktop sidebar and mobile drawer. The page uses
the existing Bright & Clean shell. The Gemini-based header places
**Tuần này**, **Tháng này** and **Toàn thời gian** in a segmented control.
The status card shows the selected Vietnam date range and last successful
update. The personal card shows rank, XP and streak. **Xem vị trí của tôi**
opens the API-provided page and focuses and scrolls to the learner's row.

HD-71 uses local initials avatars and deterministic pastel colors based only
on privacy-filtered display labels. Generic fallbacks use neutral styling.
HD-73 retains the desktop podium and the compact mobile layout. Three learners
appear in one bottom-aligned row of equal columns ordered 2–1–3 by entry
position. Two use balanced columns and one is compact and centered on mobile.
Medal colors follow actual rank, so two rank-1 entries both receive gold.
Mobile podium avatars are 40–44px. Long names truncate visually on mobile
while their full text remains accessible.

The table highlights the current learner with a separate **Bạn** badge and
shows rank, initials and display name, XP and streak. The footer shows the
rendered range and server totals, including zero results. It retains
pagination on a single page and limits page-number buttons with ellipses for
large result sets.

Initial loading uses skeletons. A background refresh retains the current
snapshot and shows **Cập nhật lúc** and a quiet progress indicator. A failed
refresh keeps valid data and offers **Thử lại**. If a weekly or monthly
rollover retains old data, the period label identifies it explicitly.
HD-72 retains the approximately 60-second visible-page poll. Polling stops
while hidden or unmounted and refreshes on visibility restoration.
HUMAN accepted the implemented visual design and mobile podium. Chromium mock
verification covered 320, 390, 768 and 1440px. HUMAN confirmed Production
acceptance after release. Individual Production scenario results were not
reported. [Acceptance and performance evidence](FEATURE_STATUS.md#prompt-337--leaderboard-v1-production-release-and-stable-graduation-checkpoint-2026-11-27)

## AI Integration V1

HD-79 limits the V1 release to Vocabulary Assistant. The Set Generator
implementation is retained with release **DEFERRED**. Availability follows
independent backend flags, both off by default. Real Gemini was verified for
Assistant in controlled TEST. Production activation remains **BLOCKED**.
The Assistant UI has HUMAN Visual Acceptance **ACCEPTED**.

Prompts 339–341 designed and implemented both flows, beginning with mock
verification. Neither flow adds a page or sidebar entry. Where available,
each flow shows Vietnamese privacy disclosure before provider submission and
identifies AI output as supplementary and potentially inaccurate.
See [verification, limitations and acceptance status](FEATURE_STATUS.md#ai-integration-v1-current-status).

### AI Set Generator (deferred)

The retained interface below applies when Generator is enabled for
verification. Its entry is hidden with the V1 Generator flag off, and
the manual **Tạo bộ từ** action remains available.

Place **Tạo bằng AI** beside the create action in **Bộ từ của tôi**. Use a
dialog about 500px wide with 16px mobile side margins and scrollable content.
The AI entry shares the Ocean AI pill with the Flashcard **Giải thích AI**
entry. The palette is purple `#A855F7`, indigo `#6366F1` and sky blue
`#0EA5E9`. Use contrast-adjusted stops `#9C43EC`, `#5E61ED` and `#077BAD`
behind the white label and Sparkles, with a subtle inset highlight and
soft shadow. The purple and indigo exception applies only to those two
entry buttons. The normal **Tạo bộ từ** action keeps its primary style.

The three fields are the learning request (300 characters maximum), CEFR
A1–C1 (default A2), and 10, 15 or 20 words (default 15). The prompt placeholder
is **Ví dụ: Từ vựng giao tiếp khi đi du lịch...**. Preserve the counter and
Gemini disclosure. CEFR and count use compact, left-aligned radio chips with
44px touch targets, blue selected styling and wrapping when needed.
The standard primary **Tạo gợi ý** button shows a spinner and **Đang tạo...**
without shifting the dialog. A live region announces loading. Inputs stay
locked during the request and the standard secondary **Hủy** remains
available. Errors preserve inputs for explicit retry. Partial results show
the actual number of words. Empty results retain the request for revision.

Open the existing personal set editor with a prefilled title, description,
selected CEFR and ordered list. Learners can edit title and description or
add or remove existing words before confirming **Tạo bộ từ**. The draft
search field includes distinct clear and magnifier buttons and supports
Enter. Icon-only close, remove and add actions have accessible names,
44px targets and visible focus. A disabled check identifies results already
in the draft. Retain the draft if save fails. On ambiguous save, prompt the learner to check My Sets before any
explicit retry. Saved sets start
with the default cover. Existing post-save cover management remains available.

### AI Vocabulary Assistant

On the back of NORMAL, SRS and Global Review Flashcards, place the compact AI
Sparkles pill after the CEFR badge in the POS row. Mobile label **AI** keeps
the accessible name **Giải thích AI** and a minimum 44px touch target. Omit
the action when the capability or selected sense is ineligible. Preserve
existing card dimensions and learning controls.

Use a layout-measured responsive presentation (`AiExplanationDialog`):
- **Desktop right-side panel** (`availableRight >= 320px`, measured from the Flashcard `.learning-flip-stage` right edge with a 16px gap and 16px viewport margin; e.g., `1280px+` viewports): Render a non-modal fixed `<aside>` panel (`320–400px` wide) top-aligned with the Flashcard, preserving the centered Flashcard's exact position and dimensions, progress bar, header, navigation, and SRS rating controls without backdrop or focus trap. Panel height stays stable across consent, loading, error, and ready states.
- **Narrow desktop, tablet, and mobile modal** (`availableRight < 320px`; e.g., `320px`, `390px`, `768px`, `1024px`, `1279px`): Render the ~540px modal `<dialog>` with 16px side margins, backdrop, and modal focus management.
- Resizing across the threshold preserves the explanation, selected tab, and pending request without duplicate requests. When focus is inside Assistant, restore it to the equivalent control or the close button if that control is unavailable. Keyboard focus can leave the desktop panel.
- On short desktops, the panel follows the Flashcard as the learning region scrolls, within viewport margins. The Assistant content scrolls independently.
- Navigating to another card or flipping back to the front face closes the panel/modal without auto-requesting the next card. Keyboard shortcuts inside the surface do not flip, navigate, or rate cards.
In the results state,
the dialog/panel size is stable and bounded by the viewport. The header, tab bar
and disclaimer footer stay stationary while the active panel scrolls
internally. The first uncached explanation in the current login session
shows the Gemini data-sharing disclosure and requires **Xem giải thích**
in the standard primary style. Closing the disclosure sends no request.
The disclosure covers the English word, part of speech, and Vietnamese meaning
sent to Gemini. CEFR is used only for internal fingerprint verification.
Once acknowledged, clicking the AI entry opens a cached result or loads
the selected explanation directly, including after a change of word or
learning session. The acknowledgement is scoped to the current in-memory
login session and approved disclosure. Logout, account change, session
termination or a disclosure/scope change requires confirmation again. A
full reload or another tab also requires confirmation because the app
keeps no shared or persistent acknowledgement. The disclaimer
**Nội dung AI chỉ để tham khảo và có thể sai.** stays visible.
Reopening a cached result in the same learning session shows it immediately,
including after five minutes (HD-77).
Only successful results are kept in RAM, up to 32, scoped by account, session,
word and meaning. The cache clears at session end, account switch or logout.
Three compact left-aligned text tabs share a single result, **Cách dùng**,
**Mở rộng** and **Ghi nhớ**. The active tab uses blue text and an underline
above the full-width divider. Preserve arrow keys, Home, End and 44px targets.
Offer loading, user-safe error, explicit retry and close. Keep close available
during load. Only the modal traps focus. Both presentations support Escape and
restore focus to the trigger when closed from inside Assistant. Escape from a
learning control closes the desktop panel and keeps focus on that control.
Interactions inside Assistant preserve the current card, face and rating
state. Leaving the learning screen
cancels a pending client request. Successful results can be reused on return
to the same active learning context in the same login session.
