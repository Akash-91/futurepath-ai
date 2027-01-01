# Architecture Explorer — implementation record

## Purpose

The `/architecture` workspace is the authenticated Behind the Scenes area for FuturePath AI. It provides source-backed navigation through the current Next.js, FastAPI, PostgreSQL, Redis/Celery, R1 and R2 implementation.

## Baseline

- Historical baseline at initial Architecture Explorer creation: `feature/career-profile-mvp` (`b422ecebce8506a9134f2e6087b9cbbe0f202ffc`).
- Current development branch: `feature/development-phase-1-2`.

The catalog describes source-backed implementation, not a live runtime topology or health monitor. Historical baselines are retained as history; current source files and the active development branch remain authoritative.

## Current screens

- Architecture overview: clickable component map and architecture summary.
- Resume processing flow: ordered, source-linked R1 processing stages.
- Components: responsibility, rationale, dependencies, source files, APIs, tables, errors, recovery, security, tests, alternatives and trade-offs.
- Database explorer: inventory of the 16 SQLAlchemy application tables and migration links.
- API explorer: route inventory from the FastAPI application and R1/R2 routers.
- Testing & CI: test-file catalog and workflow reference.
- Architecture decisions: summarized ADR-style decisions linked to the existing decision document.
- Execution traces: explicitly reports the missing stage-level event history; it does not fabricate resume IDs or events.

## Access control

The Architecture Explorer is currently available to every authenticated, active FuturePath account.

- `GET /architecture/access` validates the existing JWT session cookie.
- The backend verifies that the account exists and is active.
- No UUID allowlist or developer role is required at this stage.
- Unauthenticated, expired-session and inactive-account requests are rejected.
- This is not a public anonymous endpoint.

### Future role-based authorization

When role management is introduced, add an explicit account role (for example, `USER`, `DEVELOPER`, `ADMIN`) and enforce the desired policy on the backend. The frontend may hide navigation for presentation, but backend authorization must remain authoritative. Do not treat a client-side role flag as security.

## Current implementation boundaries

- No new application database table or migration is introduced by this initial Explorer UI.
- No new frontend graph dependency is introduced; the overview uses accessible clickable React nodes and CSS layout/animation.
- The Explorer does not query other users' resume records.
- Execution traces are not yet stage-level. The existing `processing_jobs` row provides coarse job state and timestamps only.
- The Explorer does not yet query GitHub Actions dynamically or calculate test coverage.
- API request/response schema rendering is not yet complete; the API screen is an endpoint inventory with source links.

## Next engineering phases

1. Add append-only `processing_job_events` persistence and instrument upload, dispatch, worker, extraction, persistence, retry and completion boundaries.
2. Add a user-scoped execution trace API and real event timeline.
3. Derive database metadata and ER relationships from SQLAlchemy/Alembic metadata rather than maintaining a manually curated summary.
4. Enrich API pages with request/response schemas, auth requirements, error contracts, caller and test links.
5. Add live CI run status and test-to-feature traceability.
6. Expand ADRs with explicit status, date, owners and supersession relationships.
7. Introduce backend-enforced role-based authorization when user roles are implemented.

## Verification

The source changes are committed to `feature/architecture-explorer`. Run the frontend build/lint and backend pytest suite locally before treating this change as verified.


## R2 assessment source selection

The target-role workspace supports multiple saved job-description sources for one role. During requirement review, it identifies the source currently being reviewed and passes that source ID to assessment creation. The API validates ownership, role association, active lifecycle state and confirmed requirements before creating the immutable assessment snapshot. This avoids an ambiguous "latest active source" selection when users compare multiple postings or revisions.

Relevant implementation: `app/r2_routes.py`, `frontend/app/target-roles/page.tsx`, `backend/tests/r1_e2e_smoke.py`. Regression coverage creates two active sources and verifies that the explicitly selected older source is assessed. Test execution remains pending until the current local/browser acceptance run completes.

## R2 historical evidence provenance

R2 assessments now snapshot the exact confirmed R1 skill evidence used for each matched or partial requirement. The snapshot includes skill identity/category, proficiency, years of experience, last-used date, evidence notes and source-resume reference. This is separate from the live UserSkill foreign key: R1 profile editing can delete or replace that row, so the historical assessment must not depend on it remaining present.

Migration `0016_r2_match_evidence_snapshots` adds the JSONB snapshot and backfills rows where the referenced skill still exists. `app/r2_routes.py` writes and returns the snapshot; `frontend/app/target-roles/page.tsx` displays it next to the rationale. Acceptance coverage verifies that deleting a matched skill from the live profile does not change the old assessment's evidence.

## Learning analytics and reading intelligence

The knowledge centre now records authenticated learning visits through app/learning_routes.py and the learning_sessions table (migration 0005). ReadingCoach sends sequence-numbered active-time heartbeats, max progress and interaction counts; the API caps reported time against server-observed elapsed time. A completion check stores only a completion marker and reflection character count—not the learner's written explanation or notebook content. The personal dashboard is /architecture/learning-analytics.

This is personal engagement telemetry, not proof of attention or mastery. Current aggregate metrics include visit count, total active seconds, average and median active seconds per visit, completed checks, distinct topics and last viewed time. Local browser build, migration, authenticated API integration and cross-device verification are pending. Detailed contract and limitations: docs/architecture/learning-analytics-reading-intelligence.md.


## 2026-12-26 — Welcome dashboard visual refresh

- Reworked the authenticated welcome workspace toward the FuturePath reference direction: persistent dark indigo navigation, lavender/paper surfaces, violet primary actions, restrained coral accents, rounded module cards and a career-journey overview.
- Added direct navigation to R1 Career Profile, R2 Target Roles, Architecture Explorer, Resume Workspace, Learning Plan, Interview Prep and Learning Insights.
- Added R1/R2/Architecture Explorer overview cards. R1 status is derived from the existing profile-confirmation and resume state; no fabricated R2 readiness or skill-gap metrics are shown.
- Updated the shared visual tokens and workspace surfaces to an indigo/lavender palette. This is a first product-wide styling pass; individual specialist pages still require visual regression review.
- Refined CareerCompanion into a contextual quick-navigation panel and removed its reference to the missing `/mascot.webp` asset. The current branch contains the component, but no matching mascot asset or separately identifiable creature branch/commit was found. The dashboard currently uses a branded abstract companion mark as a temporary fallback, not the original character artwork.
- Validation status: GitHub Actions run 51869220849 was in progress at the time of this documentation update. No local build, browser visual regression, or mobile-device verification has been performed by the assistant.


## One-command local Docker deployment

Run from PowerShell in the repository:

```powershell
.\scripts\deploy-local.ps1
```

The script verifies the expected feature branch and refuses to pull when the working tree has local modifications. It pulls the latest pushed commit, validates Compose configuration, starts PostgreSQL and Redis, creates a timestamped custom-format PostgreSQL backup under `backups/`, builds API/worker/frontend images, starts the Compose stack, and checks frontend/API HTTP responses. The API service's existing Compose startup command applies Alembic migrations before starting Uvicorn.

Options:
- `-SkipGitPull`: deploy the already checked-out source without pulling.
- `-SkipDatabaseBackup`: skip the pre-deployment database backup (not recommended).
- `-NoCache`: rebuild images without Docker build cache.

Safety: the script does not run `docker compose down -v`, delete named volumes, reset the database, or automatically commit/push uncommitted source changes. The developer pushes reviewed code to GitHub; the local script pulls that pushed code and deploys it. If the build fails, it stops before recreating the application stack. A successful image build alone is not treated as a successful runtime deployment; HTTP checks and container status are also reported.

## Engineering Academy expansion

The BTS workspace now includes two linked learning routes:

- `/architecture/interview-handbook` — source-backed product narrative and deep dives across Python/CPython, testing, authentication/security, PostgreSQL, distributed processing, AI/ML and HLD/LLD.
- `/architecture/testing-mastery` — practical Pytest and testing architecture guide covering fixtures, parametrization, dependency overrides, monkeypatching, HTTPX, real PostgreSQL, Redis/Celery, Playwright and CI.

The Testing & Quality page links to these routes. The scope, evidence rules, current authentication facts and hardening backlog are documented in `docs/architecture/bts-engineering-academy.md`.

These pages are educational content, not runtime health checks. Implemented code, test presence, successful execution and deployment verification must remain separate states. The current FakeSession-based tests are not PostgreSQL integration tests; workflow configuration is not proof of a passing run.


---

# Workstream 1 — Shared application foundation

## PF-01 — Shared Application Shell

**Scope:** Establish one consistent application frame around authenticated workspace routes: persistent navigation, account affordances, responsive navigation and a globally placed career companion. PF-01 describes the shared frontend shell only; it is not proof that authentication enforcement, all responsive behaviors or end-to-end account flows have passed acceptance testing.

### 1. Source implementation inventory

The inspected source on `feature/development-phase-1-2` contains the following implementation:

| File | Responsibility |
|---|---|
| `frontend/app/layout.tsx` | Next.js root layout; imports global CSS and wraps route content with `AuthenticatedShell`. |
| `frontend/app/ui/AuthenticatedShell.tsx` | Client-side shell, route classification, navigation model, active item selection, account display/menu, logout request, mobile menu state and companion mount point. |
| `frontend/app/ui/authenticated-shell.css` | Sidebar, topbar, navigation, account menu, content frame, mobile drawer/backdrop, breakpoints and reduced-motion styling. |
| `frontend/app/ui/CareerCompanion.tsx` | Context-aware visual companion, pose selection, floating placement, drag/persist behavior and quick-navigation actions. |

### 2. Component hierarchy and render boundaries

The root layout is a server component by default. It provides the document metadata and HTML document structure, then delegates the application frame to the client component. The shell is client-rendered because it reads the current pathname, maintains menu state, calls browser APIs and fetches the current account summary.

```text
Next.js RootLayout (layout.tsx)
└── html[lang=en] / body
    └── AuthenticatedShell (client boundary)
        ├── Public route?
        │   └── children only
        │
        └── Workspace route
            └── .fp-app-shell
                ├── aside.fp-app-sidebar
                │   ├── brand → /welcome
                │   ├── workspace navigation
                │   └── sidebar status/footer
                ├── .fp-app-main
                │   ├── header.fp-app-topbar
                │   │   ├── mobile navigation toggle
                │   │   ├── breadcrumb
                │   │   └── account menu
                │   ├── main.fp-app-content
                │   │   └── route children
                │   └── CareerCompanion
                └── mobile backdrop (when drawer is open)
```

This arrangement keeps the workspace frame outside individual feature pages. A route page supplies its own content; it does not need to recreate the primary sidebar, topbar, account menu or companion mount point.

**Important boundary:** the client shell is a presentation and workspace-composition layer. It does not replace server-side or backend authorization. Rendering a sidebar around a route is not evidence that the route is protected.

### 3. Root layout and public-route separation

`layout.tsx` imports `globals.css`, declares the page title and description, and wraps all route children in `AuthenticatedShell`.

The shell currently classifies only these paths as public:

- `/`
- `/register`

For those paths it returns the route children directly, without rendering the workspace sidebar, topbar, account menu or CareerCompanion. Every other pathname is treated as a workspace route and receives the shared shell.

This is a small explicit allowlist. It is easy to understand, but it has an operational implication: adding another public page (for example, a password-reset or public callback route) requires updating this classification. Otherwise that page will be wrapped in the workspace frame.

**Authentication distinction:** for non-public paths the shell calls `GET /api/auth/me` with `credentials: "include"` and `cache: "no-store"` to obtain display information. A non-OK response or fetch failure does not redirect or hide the page in this component; the rejection is intentionally left to route-level handling described as PF-02. Therefore, PF-01 source proves the account-summary lookup is attempted, not that every non-public route is access-controlled.

### 4. Navigation model and active-route behavior

Navigation is declared once in the `navigation` array in `AuthenticatedShell.tsx`:

| Destination | Label | Active predicate |
|---|---|---|
| `/welcome` | Overview | Exact pathname match |
| `/r1` | Career profile | Exact pathname match |
| `/target-roles` | Target roles | Path starts with `/target-roles` |
| `/architecture` | Architecture Explorer | Path starts with `/architecture` |
| `/architecture/mastery` | Learning library | Path starts with `/architecture/mastery` |

The shell reads the pathname through Next.js `usePathname()`. Each link evaluates its predicate to apply `is-active`; the active link also receives `aria-current="page"`. The sidebar links use ordinary anchors, so navigation follows normal browser document navigation rather than using Next.js `Link` client-side transitions.

**Active-state overlap to resolve:** the Architecture Explorer predicate also matches `/architecture/mastery`. Consequently, on a Learning Library route both the Architecture Explorer and Learning library entries satisfy their current predicates and can receive the active styling and `aria-current`. The more specific Learning Library predicate should take precedence, or the Architecture Explorer predicate should explicitly exclude the mastery subtree. This is visible directly from the source and should be corrected before PF-01 acceptance.

The navigation currently uses compact text glyphs as icons rather than a dedicated icon library. This avoids an additional dependency but gives less consistent visual weight and platform rendering than a controlled icon set.

### 5. Account menu and sign-out sequence

The account control is placed at the right side of the sticky topbar. Its avatar initial and label are derived from the account data returned by `GET /api/auth/me`:

1. Prefer `username`.
2. Fall back to `email`.
3. Fall back to the generic label `My account`.

The account button toggles `menuOpen` and exposes `aria-expanded`. When open, the menu displays the email or username and a Sign out action.

Sign-out behavior in source:

```text
User selects Sign out
        │
        ▼
POST /api/auth/logout
credentials: include
        │
        ├── request succeeds
        │
        └── request rejects / returns error
                 │
                 ▼
        finally: window.location.assign("/")
```

The browser is navigated to the public root in the `finally` block, whether the request resolves or rejects. The shell does not inspect the response body or display a sign-out error. Correct session invalidation therefore depends on the logout endpoint and cookie/session implementation; this component alone cannot prove that the server invalidated the session.

The current menu implementation does not show source-level handling for outside-click dismissal, Escape-key dismissal, focus trapping or explicit focus restoration. Those behaviors should be considered in accessibility hardening rather than assumed to exist.

### 6. Responsive mobile navigation

The desktop sidebar is fixed to the left edge, 252 px wide, and the main content reserves the same width through its left margin. At widths up to 850 px, both dimensions reduce to 220 px.

At the 700 px breakpoint:

- The sidebar becomes a drawer translated off-canvas by default.
- The main content no longer reserves a sidebar margin.
- A menu toggle appears in the topbar and updates `aria-expanded`.
- Opening the drawer adds `is-mobile-open` to the sidebar and renders a full-screen backdrop.
- Selecting a navigation link closes the drawer.
- Selecting the backdrop also closes it.
- The topbar and workspace content padding are reduced for the narrow viewport.

The CSS includes a `prefers-reduced-motion: reduce` rule that disables the sidebar and navigation transitions.

This is a CSS-and-state responsive drawer, not a separately routed mobile navigation page. The source does not establish that it has been tested on iPad Safari, touch devices, landscape orientation, keyboard-only navigation or every intermediate viewport.

### 7. Styling and layout decisions

The shell establishes local design tokens on `.fp-app-shell`:

- Ink: `#172b28`
- Muted text: `#667873`
- Borders: `#e1e9e6`
- Green accent: `#16866a`

The frame uses a pale workspace background, white fixed sidebar and translucent sticky topbar with backdrop blur. Navigation uses a restrained green active state, rounded hit areas and short transitions. The account menu is absolutely positioned relative to its trigger, with a border, rounded surface and shadow.

The content area is flexible and uses `min-width: 0` to prevent its children from forcing the shell wider than the viewport. Existing nested workspace navigation elements are hidden within the shared content frame through the `.workspace-nav` and `.fp-side-rail` selectors, avoiding duplicate navigation where those legacy elements are present.

**Trade-offs:**

- A fixed sidebar provides stable orientation on desktop, but consumes horizontal space and requires a separate mobile drawer behavior.
- A single shell centralizes navigation and account affordances, but makes route classification and navigation predicates shared concerns that must be updated carefully.
- Ordinary anchors are simple and reliable, but cause full document navigation rather than taking advantage of Next.js client transitions.
- CSS glyph icons avoid dependencies, but are less consistent than a maintained icon set.
- The account menu is intentionally small, but currently lacks several expected keyboard and dismissal behaviors.
- The shell fetches account display data on the client; this keeps the root layout independent of server-side session reads, but it can initially display the generic account label while the request is pending.

### 8. CareerCompanion placement and behavior

`CareerCompanion` is mounted once by `AuthenticatedShell`, as a sibling after the route content within `.fp-app-main`. Since the public-route branch returns before the workspace frame is rendered, the companion is not mounted on `/` or `/register`.

The companion reads the pathname independently and selects contextual copy, actions and a pose for the welcome, R1, target-role and architecture routes. Unknown workspace routes use a generic companion context. The component currently provides a visual companion and deterministic quick links; its own UI explicitly describes AI conversation as a separate planned workstream.

Placement and interaction behavior in source:

- The component maintains an `x/y` position and applies it as inline `left` and `top` coordinates.
- It restores a saved position from localStorage key `futurepath-companion-position-v1`, clamps coordinates to the current viewport and adjusts the position after resize.
- Pointer events support dragging; the updated position is saved to localStorage on pointer release after a drag.
- A click toggles the contextual bubble; a double-click toggles the resting state.
- The open state uses a listening pose; route context selects the normal pose; resting selects the sleepy pose.
- Approved pose images are preloaded in an effect to reduce image-switch delay.
- The companion's action links navigate to relevant workspace destinations.

The component is mounted inside the main application column, while its inline coordinates are based on viewport dimensions. The actual fixed/absolute positioning, z-index, bubble anchoring and responsive collision behavior also depend on the companion CSS elsewhere in the application stylesheet. The inspected file set for this PF-01 review did not include a browser rendering check, so the component's final visual placement and dialog behavior remain unverified.

### 9. PF-01 implementation status and verification evidence

| Capability | Source status | Runtime / acceptance status |
|---|---|---|
| Root layout wraps route children in a shared shell | Implemented in source | Not verified locally in this review |
| Public root and registration routes bypass the shell | Implemented in source | Not verified locally |
| Shared sidebar and topbar | Implemented in source | Not verified locally |
| Path-based active navigation | Implemented in source, with the overlapping Architecture/Learning Library predicate noted above | Not verified locally |
| Account summary lookup | Implemented in source | Endpoint/session behavior not verified |
| Account dropdown and sign-out request | Implemented in source | Logout/session invalidation not verified |
| Responsive mobile drawer and backdrop | Implemented in source/CSS | No viewport or device test evidence supplied |
| CareerCompanion mount and interaction logic | Implemented in source | Asset loading, placement and interaction not verified in browser |
| Docker build / container startup | No evidence supplied for this PF-01 review | Not verified |
| Browser automation / visual regression | No evidence supplied | Not verified |
| iPad / mobile Safari acceptance | No evidence supplied | Not verified |

**PF-01 conclusion:** the shared application shell is present in the inspected source on `feature/development-phase-1-2`. This is a source review, not a completed local acceptance run. The overlapping active-route predicate and unverified accessibility/device behaviors remain explicit follow-up items.

### 10. Workstream boundary

This documentation update covers PF-01 only.

- **PF-02 — Authentication and route enforcement:** not marked complete by this update.
- **PF-03 — User/account lifecycle and related behavior:** not marked complete by this update.
- **PF-04 — Responsive and cross-device acceptance:** not marked complete by this update.
- **PF-05 — Shared-shell hardening / remaining platform acceptance:** not marked complete by this update.

Do not infer completion of these workstreams from the existence of the shared shell. Each requires its own implementation review and evidence-backed acceptance record.


---

# Workstream 1 — Platform Foundation (PF-01 to PF-05)

**Implementation branch:** `feature/development-phase-1-2`  
**Delivery PR:** [#13 — Workstream 1 — Platform foundation and authenticated workspace](https://github.com/Akash-91/futurepath-ai/pull/13)  
**Documentation basis:** source inspection of the PR head branch. This section supersedes earlier PF-01 notes in this document where the earlier description differs from the current source.

## Workstream overview

Workstream 1 establishes the frontend application frame and the common request/session conventions around the existing FuturePath product routes. It does not replace the R1/R2 domain APIs or the Architecture Explorer implementation.

| Platform foundation | Primary source |
|---|---|
| PF-01 — Shared application shell | `frontend/app/layout.tsx`, `frontend/app/ui/AuthenticatedShell.tsx`, `frontend/app/ui/authenticated-shell.css`, `frontend/app/ui/CareerCompanion.tsx` |
| PF-02 — Authentication and session handling | `frontend/proxy.ts`, `AuthenticatedShell.tsx`, `frontend/app/lib/api.ts`, `app/main.py`, `app/security.py`, `app/config.py` |
| PF-03 — Centralized API client | `frontend/app/lib/api.ts`, `frontend/next.config.mjs`, migrated feature pages |
| PF-04 — Reusable UI foundation | `frontend/app/ui/PageStates.tsx`, `authenticated-shell.css` |
| PF-05 — Quality and release verification | `.github/workflows/r1-validation.yml`, `backend/tests/ui_smoke.cjs`, `backend/tests/r1_e2e_smoke.py` |

## PF-01 — Shared application shell

### Purpose and hosting model

`frontend/app/layout.tsx` is the Next.js root layout. It imports the global stylesheet, declares FuturePath metadata, renders the document's `html` and `body`, and wraps route children in `AuthenticatedShell`.

`AuthenticatedShell` is a client component. It owns the shared workspace chrome and the client-side state required for pathname-aware navigation, session verification, account-menu visibility and mobile navigation. Individual feature pages render as `children` inside the shared content region; they do not each create a separate global sidebar or account header.

### Component hierarchy

```text
RootLayout — frontend/app/layout.tsx (server layout)
└── html / body
    └── AuthenticatedShell — client component
        ├── Public path: "/" or "/register"
        │   └── route children only
        │
        └── Workspace path
            ├── Session gate
            │   ├── checking → "Verifying your session…"
            │   ├── unavailable → error + Try again
            │   └── authenticated
            │       └── .fp-app-shell
            │           ├── aside.fp-app-sidebar
            │           │   ├── FuturePath brand link
            │           │   └── workspace navigation
            │           └── .fp-app-main
            │               ├── header.fp-app-topbar
            │               │   ├── mobile drawer toggle
            │               │   ├── workspace breadcrumb
            │               │   └── account menu / Sign out
            │               ├── main.fp-app-content
            │               │   └── current route page
            │               └── CareerCompanion
            └── mobile backdrop (only while drawer is open)
```

### Navigation and active-route behavior

The navigation model is declared centrally in `AuthenticatedShell.tsx`:

| Route | Navigation label | Match rule |
|---|---|---|
| `/welcome` | Overview | Exact path |
| `/r1` | Career profile | Exact path |
| `/target-roles` | Target roles | `pathname.startsWith("/target-roles")` |
| `/architecture/mastery` | Learning library | `pathname.startsWith("/architecture/mastery")` |
| `/architecture` | Architecture Explorer | Starts with `/architecture` but explicitly excludes `/architecture/mastery` |

The shell reads the current route with Next.js `usePathname()`. The matching anchor receives `is-active` and `aria-current="page"`. The Architecture Explorer predicate explicitly excludes the mastery subtree so that the Learning Library has its own active item. Navigation currently uses ordinary anchors rather than Next.js `Link` components; this is simple and robust but performs document navigation rather than client-side route transitions.

### Account menu and logout

The shell obtains the account display object from `GET /auth/me` through the centralized client. The account trigger displays the first character and username/email fallback. It toggles a small menu showing account identity and a Sign out action.

Sign-out calls `POST /auth/logout` through `apiFetch`. The browser is sent to `/` in a `finally` block, so navigation occurs even if the request fails. The backend logout handler deletes the configured session cookie at path `/` and returns `{"authenticated": false}`.

This source establishes a browser-cookie deletion request and subsequent navigation. It does **not** establish server-side revocation of a copied, unexpired stateless JWT; see PF-02.

### Responsive navigation and styling

`authenticated-shell.css` defines the shared sidebar, sticky topbar, content frame, account dropdown and mobile drawer. Desktop uses a fixed 252 px sidebar; at widths up to 850 px it becomes 220 px. At 700 px and below, the sidebar is translated off-canvas until the menu toggle opens it; a full-screen backdrop closes it, and selecting a navigation link closes the drawer.

The stylesheet includes visible `:focus-visible` outlines for shell navigation/account controls and a `prefers-reduced-motion: reduce` rule that removes the shell's sidebar/navigation transitions. This is source-level styling, not evidence of keyboard or mobile-device acceptance.

### Public and workspace presentation

Both `frontend/proxy.ts` and the shell use the explicit public-path set `/` and `/register`. These paths bypass the workspace frame. Other page paths are treated as workspace paths: the proxy checks for a session-cookie value and the shell performs session verification before rendering the workspace chrome and route children.

Existing R1, R2 and Architecture Explorer pages are hosted as route children within `.fp-app-content`. The shell does not reimplement their business logic. It provides consistent global navigation and account affordances around them.

### Career Companion mounting strategy

`CareerCompanion` is mounted once by the authenticated branch of `AuthenticatedShell`, after `main.fp-app-content` inside `.fp-app-main`. It is therefore absent from the public root and registration presentations. It independently reads the pathname and selects contextual copy, quick links and a pose for welcome, R1, target-role and architecture routes; other workspace paths use a generic context.

The component supports local position persistence, pointer dragging, viewport clamping, pose-image preloading, opening/closing its contextual bubble and a resting state. It is a deterministic visual/navigation companion; this source does not implement an LLM conversation backend. Its image paths include thoughtful, cheerful, waving, curious, excited, listening and sleepy pose assets. Asset availability and actual rendered placement still require browser verification.

## PF-02 — Authentication and session handling

### Trust boundaries

The platform uses two distinct checks for a protected page:

1. **Next.js proxy — optimistic navigation gate:** checks only whether the configured cookie name (`futurepath_session`) is present in the incoming request.
2. **FastAPI — authoritative authentication:** decodes and verifies the JWT, resolves the user record and rejects missing, invalid/expired or inactive users.

The proxy does not decode or cryptographically validate the JWT. A stale, malformed or expired cookie can pass the proxy's presence check and must still be rejected by the backend. Protected API endpoints must continue resolving the current user independently; frontend navigation is not an API security boundary.

### Protected-page request flow

```text
Browser requests /welcome (or another matched workspace page)
        │
        ▼
Next.js proxy.ts
        │
        ├── path is "/" or "/register" ──► allow public page
        │
        └── workspace path
              │
              ├── no futurepath_session cookie
              │       └── redirect to "/"
              │
              └── cookie exists (presence only)
                      └── continue to Next.js route
                              │
                              ▼
                    AuthenticatedShell
                              │
                              └── GET /api/auth/me
                                      │
                                      ▼
                                Next.js API rewrite
                                      │
                                      ▼
                                    FastAPI
                                      │
                           verify JWT + load active user
                                      │
                         ┌────────────┴─────────────┐
                         │                          │
                      200 user                    401 / error
                         │                          │
                 render shared shell          401 → redirect "/"
                 and route children            other failure → error + retry
```

In the shell, a pathname change triggers another `/auth/me` request. The shell renders a verification status while checking and does not render the authenticated workspace until the current pathname has a successful verification result. A 401 navigates to `/`; a non-OK response or network failure is caught as an unavailable verification state with a Try again action. The current implementation does not distinguish transient network errors from other non-401 HTTP failures in that error presentation.

### Login, registration and logout sequence

```text
Login UI                  Next.js /api proxy                 FastAPI
   │                              │                             │
   │ POST /api/auth/login         │                             │
   │ credentials: include         │                             │
   ├─────────────────────────────►│ rewrite /auth/login         │
   │                              ├────────────────────────────►│
   │                              │                       lookup user
   │                              │                       verify password
   │                              │                       issue JWT cookie
   │                              │◄────────────────────────────┤
   │◄─────────────────────────────┤ response + Set-Cookie       │
   │ navigate to workspace        │                             │
   │                              │                             │
   │ GET /api/auth/me             │                             │
   ├─────────────────────────────►│────────────────────────────►│
   │                              │                       decode JWT
   │                              │                       load active user
   │◄─────────────────────────────┤◄────────────────────────────┤
   │ render authenticated shell  │                             │
   │                              │                             │
   │ Sign out                     │                             │
   │ POST /api/auth/logout        │                             │
   ├─────────────────────────────►│────────────────────────────►│
   │                              │                       delete cookie
   │◄─────────────────────────────┤◄────────────────────────────┤
   │ navigate to "/"              │                             │
```

Password login uses `POST /auth/login` with the OAuth2 password form fields. Registration uses `POST /auth/register`; both successful paths set the session cookie. Google login/callback is also present in `app/main.py` when Google client configuration is supplied. The UI login flow and registration flow are distinct from the later shell verification request.

### Backend token and cookie facts

- `app/security.py` hashes passwords with `pwdlib.PasswordHash.recommended()` and verifies them with the same abstraction.
- JWTs use HS256 and carry `sub` (user identifier) and `exp` (expiry).
- `app/config.py` supplies `jwt_secret`, `jwt_expire_minutes`, `auth_cookie_name` (default `futurepath_session`) and `cookie_secure`.
- `app/main.py` sets the cookie as HttpOnly, SameSite=Lax, path `/`, with Secure controlled by configuration and max-age derived from JWT expiry.
- Current-user resolution decodes the JWT, resolves the UUID-backed user and checks `is_active`.
- The logout endpoint deletes the browser cookie. There is no token denylist or server-side per-session revocation shown in the inspected implementation.

### Security limitations and explicit non-claims

- Cookie presence at the proxy is not JWT validation.
- SameSite=Lax is a cookie attribute, not proof of a complete CSRF defence. No explicit CSRF token/origin-validation mechanism was established by this source review.
- No password-reset flow was established in the inspected files.
- Cookie deletion is not equivalent to revoking a copied stateless JWT before its expiry.
- Do not describe this as enterprise-grade authentication. Production hardening still includes secret management/rotation, HTTPS Secure-cookie enforcement, CSRF threat modelling and controls, login abuse/rate limiting, session revocation requirements and security testing.

## PF-03 — Centralized API client

### Request path

Browser feature code calls `apiFetch` or `apiJson` with a relative API path. The shared client prefixes `/api`; Next.js rewrites that same-origin path to the FastAPI service.

```text
Browser page / component
       │ apiFetch("/r1/career-profile")
       ▼
Same-origin request: /api/r1/career-profile
       │
       ▼
Next.js rewrite in next.config.mjs
/api/:path*  ───────────────►  http://api:8000/:path*
       │
       ▼
FastAPI endpoint
       │
       ▼
HTTP response / JSON
       │
       ▼
apiFetch / apiJson → calling page
```

This avoids hardcoding `http://localhost:8000` in browser code. When the UI is opened from an iPad or another LAN client, `localhost` would refer to that device itself. A same-origin `/api` request stays on the host serving the frontend; the Next.js server performs the internal service-to-service rewrite to `api:8000`.

### Client behavior

`frontend/app/lib/api.ts` exports:

- `apiFetch(path, init)`: builds the `/api` URL, forces `credentials: "include"`, defaults cache to `"no-store"` unless the caller explicitly supplies a cache mode, and returns the raw `Response`.
- `apiJson<T>(path, init)`: calls `apiFetch`, parses JSON defensively, and throws `ApiError` for non-2xx responses. It extracts a string `detail` when available and otherwise uses an HTTP-status message.
- `ApiError`: carries `status` and `detail`. A fetch/network failure is normalized to status `0` and a user-facing service-connectivity message.

The client centralizes credential and cache defaults, but callers still decide how to present errors and whether to parse non-JSON responses. `apiFetch` itself does not throw for HTTP 4xx/5xx; `apiJson` performs that status check.

### Migrated call sites verified in source

| Page / component | Usage observed |
|---|---|
| `LoginPage.tsx` | `apiFetch("/auth/login")` |
| `register/page.tsx` | `apiFetch("/auth/register")` |
| `welcome/page.tsx` | `apiJson` for current user, R1 profile, resumes, processing jobs, profile save/confirm, upload, retry and logout |
| `r1/page.tsx` | `apiFetch` for profile read and confirmation; imports shared Loading/Empty/Error states |
| `r1/edit/page.tsx` | `apiFetch` for profile read/update |
| `target-roles/page.tsx` | `apiJson` for session lookup, R2 roles, source extraction and assessment; imports shared Loading/Empty states |
| `architecture/learning-analytics/page.tsx` | `apiJson("/learning/analytics/me")` |

The client also serves the shell's `/auth/me` and logout calls. The request abstraction is centralized; this does not mean every fetch in the entire frontend repository has been audited or migrated.

## PF-04 — Reusable UI foundation

### Shared state components

`frontend/app/ui/PageStates.tsx` exports four presentation components:

| Component | Contract | Source-level use verified |
|---|---|---|
| `LoadingState` | Title plus optional description; `role="status"`, `aria-live="polite"` | R1 profile page and Target Roles page |
| `EmptyState` | Required title/description and optional action slot | R1 profile empty sections and Target Roles empty-list state |
| `ErrorState` | Optional title, required description and optional retry callback; `role="alert"` | R1 profile unavailable state |
| `StatusMessage` | Inline children with info/success/error tone; error uses `role="alert"`, other tones use `role="status"` | No usage was established in the reviewed call sites; exported component should not be described as broadly adopted |

Other pages still contain page-specific alert, notice and loading markup. Reusable component availability and actual adoption are separate facts.

### Shared shell quality styling

The shared shell stylesheet defines responsive layout rules, visible `:focus-visible` outlines for the brand/navigation/account/mobile-toggle controls, and reduced-motion behavior for shell transitions. It also contains shared styles for the `.fp-state` state components and `.fp-status-message` tone classes.

These styles improve consistency at the shell boundary. They do not prove every control across every feature page has complete keyboard support, accessible naming, focus management or reduced-motion coverage. The account dropdown currently has no explicit focus trap, Escape-key close or outside-click dismissal in the inspected shell source.

### Session verification states

The shell provides three session states:

- `checking`: a status message while `/auth/me` is pending or while the current route has not yet been verified.
- `authenticated`: renders the shared application frame and route children.
- `unavailable`: an alert with a retry action for non-401 HTTP errors or network failures.

A 401 is handled separately by redirecting to the public root. These shell-level states are not the same components as `PageStates.tsx`; they are implemented directly in `AuthenticatedShell.tsx`.

## PF-05 — Quality and release verification

### Workflow trigger and execution

`.github/workflows/r1-validation.yml` defines a single job named `r1` on `ubuntu-24.04`. Push triggers include `main`, `feature/architecture-explorer` and `feature/development-phase-1-2`. Pull-request triggers target `main` and `feature/architecture-explorer`; PR #13 targets `main`, so it matches the pull-request trigger. A manual `workflow_dispatch` trigger is also configured.

### Automated pipeline stages

| Stage | Workflow action | What it establishes if the run passes |
|---|---|---|
| Checkout/runtime | Checkout action; Python 3.12 setup | Repository source and Python runtime are prepared |
| Backend dependencies | `pip install -r backend/requirements.txt` | Python test/runtime dependencies install |
| CI environment | Writes a CI `.env` with PostgreSQL database/user/password values | Compose services receive test DB configuration |
| Frontend validation | `npm install`, `npm run lint`, `NEXT_PUBLIC_API_BASE_URL=/api npm run build` | Frontend lint and production compilation pass |
| Image build | `docker compose build api frontend` | API and frontend images build |
| Backend unit tests | `docker compose run --rm api python -m pytest -q /app/tests` | Backend test suite passes in the API container |
| Compose startup | `docker compose up -d` | Services declared by Compose are started |
| Migration verification | `alembic upgrade head`, then `alembic current` | Fresh CI database migrates to the latest revision and reports current revision |
| API health | Retried `GET http://localhost:8000/health` | API health endpoint responds successfully |
| Frontend route smoke | Retried HTTP requests to `/welcome`, `/target-roles`, `/architecture/learning-analytics` | Those frontend routes respond over HTTP; this is not full authenticated browser validation |
| Browser UI smoke | Installs Playwright Chromium and runs `backend/tests/ui_smoke.cjs` | Headless Chromium completes registration, profile save/confirmation and R2 target-role/JD extraction/assessment journey |
| Worker readiness | Polls Compose worker logs for `ready.`; fails if worker exits or timeout occurs | Celery worker reaches its logged ready state |
| R1 API/worker acceptance | Runs `backend/tests/r1_e2e_smoke.py` against the Compose stack | HTTPX acceptance covers registration, logout/login, resume upload and async processing, profile evidence/edit/confirmation and further R1 checks in the script |
| Failure diagnostics | Captures Compose status and API/worker logs on failure | Failure context is retained in workflow output |
| Teardown | `docker compose down -v` in CI `if: always()` step | CI resources/volumes are removed after the job; this is isolated ephemeral CI, not a local developer command |

The explicit Docker image build step builds `api` and `frontend`. The workflow then starts the Compose services and separately waits for the worker. Do not rewrite this as an explicit `docker compose build worker` step unless the workflow is changed.

### What the browser and API acceptance actually cover

The Playwright smoke script creates a unique account through the registration UI, verifies navigation to Welcome, saves and confirms a profile, creates a target role, submits a job description, extracts requirements and runs a role comparison. It checks for expected assessment output and browser page errors.

The HTTPX R1 acceptance script runs against the live API/worker stack. It checks API health and anonymous denial for a protected R2 endpoint, registration, logout/login, PDF resume upload, asynchronous job completion, extracted profile evidence, partial profile update and explicit confirmation. Consult the current script for the remainder of its assertions; the workflow command invokes the full script.

These are CI automated checks. The workflow does not, by itself, prove manual laptop or iPad acceptance, visual correctness at all breakpoints, real-user browser compatibility, full session-revocation semantics or production readiness.

### Verification status for this documentation update

The workflow file and test scripts were inspected as source. This documentation task did not execute the workflow or inspect a completed run result. PR #13 was observed as **open and draft** at the time of review; its PR description states that a prior run failed during frontend validation and a newer run was in progress. Therefore:

- Pipeline stages: **configured in source**.
- Current final-head CI pass: **not verified by this documentation update**.
- Local Docker build/runtime: **not verified**.
- Manual desktop acceptance: **not verified**.
- iPad/LAN URL acceptance: **not verified**.

## Platform-level architecture decisions and trade-offs

1. **Cookie-presence proxy + backend JWT validation:** the proxy gives an early redirect for requests with no cookie, while the backend remains authoritative. This avoids duplicating cryptographic/session logic in the Next.js proxy, but allows a stale cookie to reach the frontend before backend verification rejects it.
2. **Same-origin API path:** browser code targets `/api`, and the Next.js server rewrites internally to the API service. This avoids device-localhost errors and centralizes browser credentials, but makes the Next.js server/rewrite part of the request path.
3. **Client-side session verification:** the shell obtains current-user display data and gates the workspace render in the browser. This creates a visible verification state and keeps the root layout independent of server-side session reads, but protected backend APIs must remain independently secured.
4. **Shared shell composition:** R1, R2 and BTS pages are children of one shell, reducing duplicated navigation and account UI. Route exceptions and navigation predicates therefore become central configuration that must be maintained.
5. **Reusable state primitives:** common loading/empty/error/status components reduce repeated UI patterns, but adoption is incremental; existing page-specific states remain until migrated.
6. **CI plus manual acceptance:** automated checks make core flows repeatable, while desktop/iPad checks remain separate because viewport, browser, touch and LAN behavior cannot be inferred from a green unit-test result.

## PF-01 to PF-05 evidence ledger

| Workstream | Implemented in source | Automated verification configured | Current pass verified here | Manual desktop/iPad verified here |
|---|---|---|---|---|
| PF-01 Shared shell | Yes | Indirectly through build/browser smoke | No | No |
| PF-02 Authentication/session | Yes | API acceptance includes auth flows; browser UI smoke uses registration | No current final-head result inspected | No |
| PF-03 Central API client | Yes | Build and journeys exercise migrated call sites | No current final-head result inspected | No |
| PF-04 Reusable UI foundation | Yes; adoption varies by component | Build and browser journey | No current final-head result inspected | No |
| PF-05 Quality/release pipeline | Workflow and test scripts configured | Yes, by design | No current final-head result inspected | No |

**Interpretation:** “Implemented in source” means the code/configuration exists. “Automated verification configured” means the workflow contains the check. Neither means the final head commit passed. Manual acceptance remains a separate release gate.


---

# R1 — Universal Resume Intelligence: implementation deep dive

**Source branch:** `feature/development-phase-1-2`  
**UI entry:** Behind the Scenes → **R1 · Resume intelligence**  
**Evidence rule:** statuses below describe source implementation, not a claim that the latest branch has passed CI or has been deployed locally.

## Capability status at a glance

| Capability | Source status | Exact boundary |
|---|---|---|
| PDF upload | Implemented | Extension/MIME, empty, configured size and per-user SHA-256 duplicate checks |
| DOCX upload | Implemented | python-docx paragraph and table extraction |
| OCR for scanned PDF pages | Partial | Best-effort PyMuPDF render + Tesseract fallback; unavailable dependencies return no OCR text |
| Private file storage | Implemented | Local filesystem under configured root; user/resume key and path containment |
| Resume Library | Implemented | List, metadata read, file download, archive, delete, primary selection |
| OpenAI structured extraction | Implemented when configured | Chat Completions JSON Schema; configured model defaults to gpt-4o-mini |
| Deterministic fallback | Implemented | Used when API key is absent; fixed heading/date patterns limit recall |
| Evidence snippets/confidence | Implemented in extraction JSON | Not a dedicated relational evidence table |
| Source-resume association | Implemented | Normalized records use nullable `source_resume_id` |
| Multi-resume safe preservation | Implemented | New extraction is retained without overwriting a populated confirmed profile |
| Automatic semantic merge/conflict engine | Not implemented | No canonical fact resolution or many-to-many evidence graph |
| User review/edit/confirm | Implemented | Profile-level edit and explicit confirmation |
| Per-fact accept/reject inbox | Not implemented | No independent accept/reject action for every extracted fact |
| Extraction version history UI | Not implemented | Worker uses `r1-v1`; uniqueness is per resume/version |
| R2 consumption | Implemented | R2 assessment uses confirmed R1 profile snapshot |
| Stage-level observability | Partial | Job-level state/errors/timestamps only; no append-only event timeline |

## 1. Ingestion boundary and upload contract

The upload endpoint is `POST /resumes` in `app/main.py`. It authenticates the user before processing the file. The original filename is reduced to its basename, extension is checked against PDF/DOCX, and content type must match the extension or be `application/octet-stream`.

The configured limit is `max_resume_size_mb` (default 10 MB). The endpoint reads at most limit + 1 bytes, rejects empty files (400), oversized files (413), unsupported/mismatched types (415), and duplicate content for the same user (409). SHA-256 is calculated over the uploaded bytes; duplicate detection is exact-byte equality, not semantic or fuzzy similarity.

The API creates a UUID resume ID and storage key in the form `user_id/resume_id.pdf` (the suffix is currently hard-coded by `ResumeStorage.key_for`, even though DOCX uploads are accepted; the key is an opaque storage key, while the database retains the correct content type). Metadata and a queued `ProcessingJob` are written in the same DB transaction. The file is saved before commit; on storage/commit failure the transaction rolls back and the file is deleted. The Celery task is dispatched after commit. A broker dispatch failure after commit can therefore leave a queued job without a successfully dispatched message; an outbox/reconciliation mechanism is a production improvement.

Every read/action is scoped by both resource ID and authenticated user ID. `ResumeStorage.path_for` resolves the path and rejects keys escaping the configured root. This is path containment, not encryption-at-rest or managed object-storage security.

## 2. Resume Library API and behavior

| Method | Endpoint | Behavior |
|---|---|---|
| POST | `/resumes` | Validate, checksum, persist and enqueue |
| GET | `/resumes` | List active resumes; `include_archived=true` includes archived |
| GET | `/resumes/{resume_id}` | Read owned metadata |
| GET | `/resumes/{resume_id}/file` | Download owned original file |
| POST | `/resumes/{resume_id}/primary` | Set one active resume as primary for the user |
| POST | `/resumes/{resume_id}/archive` | Mark archived and clear primary flag |
| DELETE | `/resumes/{resume_id}` | Delete DB record then stored file |
| GET | `/resumes/{resume_id}/processing-job` | Latest job for owned resume |
| GET | `/processing-jobs/{job_id}` | Read owned job status |
| POST | `/processing-jobs/{job_id}/retry` | Requeue failed/cancelled job |

The backend exposes a file download route, not a distinct preview API. The frontend's upload surface has historically emphasized PDF; the backend ingestion contract accepts both PDF and DOCX. Do not infer DOCX UI support from backend acceptance alone without checking the active upload input's accept attribute.

Deletion commits the database deletion before deleting the file. A filesystem deletion failure can leave an orphaned file; a cleanup/reconciliation job is a future hardening item. The current storage is local filesystem storage and must be mounted durably/shared by API and worker containers; it is not S3/Azure Blob.

## 3. Text extraction, layout and OCR

`app/document_ingestion.py` dispatches by filename suffix/content type:

- DOCX: python-docx reads non-empty paragraphs and table rows; table cells are joined with separators. The result is bounded to 120,000 characters.
- PDF: pypdf extracts page text with `extraction_mode="layout"`, falling back to ordinary `extract_text()` for compatibility.
- OCR fallback: if a page yields fewer than 40 characters, the code attempts PyMuPDF rendering at 2× and Tesseract OCR for that page.
- OCR exceptions/import/runtime failures return an empty OCR result; original extracted page text is retained as fallback. The combined document is bounded to 120,000 characters.

This is best-effort OCR, not a guaranteed scanned-document service. There is no persisted OCR confidence, language selection, page-level OCR audit, quality threshold or user correction UI. Layout mode helps preserve spatial reading order but cannot perfectly reconstruct arbitrary multi-column or graphical layouts.

## 4. AI extraction strategy

`app/resume_processing.py` builds a strict JSON Schema with `additionalProperties: false`. It covers:

- headline, summary, current location and years of experience;
- employment records, dates, current role, descriptions and achievements;
- education, qualifications, fields of study and dates;
- skills, category, proficiency, experience duration and last-used date;
- projects, technologies and URLs;
- certifications, issuer, credential identifiers and dates.

When `openai_api_key` is configured, the backend sends the extracted text to `https://api.openai.com/v1/chat/completions`, using `settings.openai_model` (default `gpt-4o-mini`), temperature 0 and strict JSON Schema response format. The system prompt requests semantic section recognition, employment/date/description association, evidence snippets and 0–1 confidence, and explicitly prohibits invented facts.

The model's schema compliance constrains output shape; it does not prove factual correctness. The backend parses JSON and validates that expected collections are arrays, drops non-object collection members, trims scalar text and rejects an extraction with no usable career content. This is structural validation, not a complete domain-level truth validator.

If no OpenAI API key is configured, `deterministic_extract` is selected. It recognizes a fixed set of headings and month/year date patterns. It is reproducible and low-cost but has lower recall on unusual headings, complex layouts and non-standard date formats. A provider timeout, quota/HTTP error, invalid JSON or validation failure is not automatically converted to deterministic output; it enters the task error/retry path.

## 5. Evidence and provenance model

Each extraction is persisted in `resume_extractions` with `resume_id`, `extractor_version`, status, JSONB `extracted_data`, error details and timestamps. A unique constraint enforces one record for each resume/extractor-version pair. The current worker uses `r1-v1`.

Extracted fact objects can contain `evidence` and `confidence`. Normalized career entities also retain `source_resume_id` where the model supports it: experiences, education, projects, certifications and user skills. The R1 profile response resolves those resume IDs to a user-owned filename/source map.

There is no separate normalized `evidence` table in the inspected model set, and no many-to-many table connecting one canonical career fact to multiple supporting resumes. Therefore provenance today is per extraction JSON and a single source-resume reference per normalized row. It is not a full provenance graph.

The `skills` table canonicalizes names using lowercase plus whitespace normalization and a unique normalized-name constraint. It does not implement broad semantic synonym/entity resolution (for example, automatically equating all variants of a technology name).

## 6. Review, corrections and confirmation

The R1 API returns the profile, experiences, education, projects, certifications, skills and a source-resume evidence map. Users can save corrections through `PUT /r1/career-profile` and confirm through `POST /r1/career-profile/confirm`. The confirm endpoint rejects an empty profile. A subsequent edit clears the confirmed state and requires reconfirmation.

The worker protects a populated, user-confirmed profile. A subsequent resume still receives its own extraction record, but its extraction is not blindly applied over user-approved profile facts. For an unconfirmed profile, extraction persistence updates the profile and source-linked career entities.

This is profile-level human review and confirmation. It is not an extraction-review inbox with per-field accept/reject, side-by-side versions, conflict adjudication or a full audit history of each correction. Those are future capabilities.

## 7. Multi-resume behavior: safe preservation, not automatic merging

Multiple resumes can belong to one user. Each is independently stored, checksummed, processed and associated with a versioned extraction. For a profile that already contains confirmed content, the task persists the new resume's extraction JSON and leaves the confirmed profile unchanged.

That is a deliberate trust safeguard. It does not automatically deduplicate employment records across two resumes, rank contradictory dates, consolidate equivalent skills semantically, or attach multiple source references to one canonical fact. The user must review and edit the profile using the current profile workflow. A true merge engine requires explicit identity rules, field-level provenance, conflict policies and a review/acceptance UI.

## 8. Persistence and relationships

R1 SQLAlchemy entities:

| Table | Purpose | Key relationships |
|---|---|---|
| `users` | Account owner | Parent of resumes/profile/evidence |
| `resumes` | File metadata, checksum, archive/primary flags | FK `user_id` |
| `processing_jobs` | Queue/job lifecycle | FK `user_id`, nullable `resume_id` |
| `resume_extractions` | Versioned structured extraction | FK `resume_id`; unique resume + version |
| `career_profiles` | One summary/profile per user | Unique FK `user_id` |
| `experiences` | Employment facts | FK `user_id`, nullable `source_resume_id` |
| `education` | Education facts | FK `user_id`, nullable `source_resume_id` |
| `projects` | Project facts | FK `user_id`, nullable `source_resume_id` |
| `certifications` | Certification facts | FK `user_id`, nullable `source_resume_id` |
| `skills` | Shared normalized skill catalog | Unique `normalized_name` |
| `user_skills` | User-to-skill relation and proficiency/evidence notes | FK `user_id`, `skill_id`, nullable `source_resume_id` |

`career_profile_embeddings` is an embedding foundation introduced by migration 0002 and reconciled by 0003. Current R1 confirmation code computes a canonical profile snapshot hash and upserts a pending marker with model `pending-r1-foundation`, dimensions 0 and no embedding payload. This is not a populated vector index, pgvector deployment or production semantic retrieval.

Alembic revision chain in the inspected repository: `0001_initial_schema` → `0002_r1_profile_confirmation_embeddings` → `0003_r1_schema_reconciliation` → `0004_r2_target_role_gap` → `0005_learning_analytics`. This is the source migration chain; the live database revision was not queried in this review.

## 9. Worker lifecycle, retries and failure handling

The upload endpoint commits resume metadata and a queued processing job, then dispatches `process_resume_job.delay(job_id)`. The Celery task:

1. loads the job and ignores missing, succeeded or cancelled jobs;
2. marks it running, increments attempt count and commits start time;
3. loads the resume bytes from private storage;
4. extracts text and calls the configured extraction strategy;
5. persists extraction/profile data and verifies education persistence;
6. marks success and finish time;
7. on failure, rolls back, stores `PROCESSING_FAILED` and a bounded error message, retries with exponential countdown (60 seconds × 2^(attempt−1), capped at 900 seconds) while attempts remain below `max_attempts` (default 3), then marks terminal failure.

A special education-normalization recovery path reparses the source text and attempts deterministic education recovery before consuming normal retry budget. Retry endpoint accepts only failed or cancelled jobs and re-dispatches the same job. This is not a full idempotent/outbox design; duplicate task delivery and crash windows still deserve integration testing.

The `processing_jobs` row is the current operational record: status, attempts, max attempts, error code/message and lifecycle timestamps. No append-only per-stage event table or live stage trace was verified. Do not log resume text, evidence snippets, passwords, JWTs or provider secrets.

## 10. R2 consumption contract

R2 reads the user-scoped R1 career snapshot and requires both the career profile and job-description requirements to be explicitly confirmed before creating an assessment. Requirement review supports user correction of text, skill mapping and importance. Assessments retain source/profile snapshot hashes and a scoring-rule version. User-facing classifications are matched, partial, missing and unknown.

R2 now creates persisted learning/project/practice actions from gap results, tracks their progress, and retains assessment history. The implementation is deterministic and evidence-oriented; it is not an LLM-based career judge or a production RAG/agent pipeline.

## 11. Source ownership map

- Upload, Resume Library, download/archive/delete/primary and job status: `app/main.py`.
- Format dispatch, DOCX/PDF parsing and OCR fallback: `app/document_ingestion.py`.
- Private filesystem path containment: `app/storage.py`.
- LLM schema, deterministic parser, validation, normalization and persistence: `app/resume_processing.py`.
- Celery orchestration, confirmed-profile preservation, retry and education recovery: `app/tasks.py`.
- Career profile read/update/confirm and evidence map: `app/r1_routes.py`, `app/r1_profile.py`.
- SQLAlchemy schema: `app/models/core.py`, `app/models/career.py`, `app/models/r2.py`.
- Runtime settings: `app/config.py`.
- R1 profile presentation: `frontend/app/r1/page.tsx`, `frontend/app/welcome/page.tsx`.
- R2 target roles, source lifecycle, requirement review, gap assessment and action plan: `app/r2_routes.py`, `app/models/r2.py`, `frontend/app/target-roles/page.tsx`.

## 12. Verification evidence and remaining work

Source files and migration definitions were inspected on the requested branch. The repository contains `backend/tests/r1_e2e_smoke.py`, `backend/tests/test_education_recovery.py` and `backend/tests/test_r1_profile_helpers.py`; test presence is not proof of execution. This documentation/UI update did not run pytest, Docker, migrations, browser acceptance or iPad tests.

Recommended next steps: add real PostgreSQL integration tests for constraints/transactions; Redis/Celery delivery and duplicate-task tests; persist stage-level events; classify provider quota/timeout/invalid-output errors; make upload UI accept DOCX consistently; add a preview experience; add per-fact provenance and conflict-aware multi-resume review; add durable object storage and file cleanup reconciliation; and measure OCR quality.


## R2 — Career Intelligence MVP architecture update (28 December 2026)

### Component flow

```mermaid
flowchart TD
  U[Authenticated user] --> UI[Target Roles workspace]
  UI --> API[FastAPI R2 routes]
  API --> TR[(TargetRole)]
  API --> RS[(RoleSource)]
  RS --> EX[Deterministic requirement extraction]
  EX --> RR[(RoleRequirement)]
  UI --> REVIEW[User review and confirmation]
  REVIEW --> RR
  REVIEW --> CONF[requirements_confirmed_at]
  CONF --> ASSESS[Gap assessment]
  R1[(Confirmed R1 career profile)] --> ASSESS
  RR --> ASSESS
  ASSESS --> GA[(GapAssessment)]
  ASSESS --> RM[(RequirementMatch)]
  ASSESS --> CA[(CareerAction)]
  UI --> PROGRESS[Action status updates]
  PROGRESS --> CA
  UI --> HISTORY[Assessment history]
  HISTORY --> GA
```

### Persistence additions

Migration `0014_r2_career_actions` adds `role_sources.requirements_confirmed_at` and the `career_actions` table. Career actions reference the assessment and optionally the requirement match that motivated them. User ownership is stored on every action row. Status values are constrained by API validation to `not_started`, `in_progress`, and `completed`.

### API additions

- Load requirements for a saved source and confirm user corrections.
- Block assessment until the source requirements and R1 profile are confirmed.
- List assessment history for a target role.
- List actions for an assessment and update action status.

### Current implementation boundary

Matching remains deterministic with a small explicit skill taxonomy and related-skill pairs. Unknown requirements are not silently treated as missing. Learning/project actions are transparent templates, not personalized LLM outputs. RAG, embeddings, vector retrieval, job-market ingestion and agentic automation remain later-release scope.

### Validation status

Implementation and acceptance-test updates are committed to the active development branch. The latest known CI run predates this batch; the previous browser failure was a stale navigation selector, now corrected. Migration, R2 integration, browser workflow and local Docker validation remain pending.


## R2 — Immutable assessment input snapshots

R2 now distinguishes three inputs that must remain independently auditable:

1. Raw job-description source: `RoleSource.content_hash`.
2. User-reviewed requirement interpretation: `GapAssessment.requirements_snapshot_hash`.
3. Confirmed candidate profile: `GapAssessment.profile_snapshot_hash`.

Every `RequirementMatch` stores the exact requirement text, normalized skill and importance used during scoring. A user may correct a source and confirm it again, but an existing assessment remains unchanged; only a new assessment uses the revised requirement set. Migration `0015_r2_assessment_snapshots` adds these snapshot columns and backfills existing match rows from their linked requirements.

This preserves reproducibility and prevents the UI from showing a historical score beside newly edited requirement text. The E2E acceptance test covers this behavior. Execution on the latest branch remains pending.


## Resume-scoped career profile architecture

The current R1/R2 design uses one independent career profile per resume. `career_profiles` is unique by `(user_id, resume_id)`; normalized career facts and skills retain `source_resume_id` ownership. The Career Profile API resolves the user's current primary, non-archived resume and returns only its profile and facts.

Resume extraction writes into the profile belonging to the processed resume. The structured profile editor updates professional identity, work history and achievements, skills, projects, education, certifications and preferences without changing the source document. Primary-resume changes switch the active profile and refresh the user-level embedding invalidation record. New R2 assessments snapshot only confirmed facts from that active profile. Previously created assessment snapshots remain historical and are not recalculated when the active resume changes or a resume is deleted.

Migration `0017_resume_scoped_career_profiles` preserves the legacy profile on the primary (or latest active) resume, creates profiles for other resumes from their own extraction, reconstructs per-resume skill rows from extraction history, and detaches evidence pointers that cross resume ownership. Resume deletion cascades to its profile and career facts. Cross-resume conflict discovery remains informational; cross-resume merges are rejected.

Decision record: `docs/decisions/ADR-012-resume-scoped-career-profiles.md`.

**Validation status:** Source changes are pushed, but migration execution, backend tests, frontend lint/build and primary-switch/delete browser acceptance are still pending. Do not treat source presence as proof of runtime acceptance.
