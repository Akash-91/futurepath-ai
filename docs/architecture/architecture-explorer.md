# Architecture Explorer — implementation record

## Purpose

The `/architecture` workspace is the authenticated Behind the Scenes area for FuturePath AI. It provides source-backed navigation through the current Next.js, FastAPI, PostgreSQL, Redis/Celery, R1 and R2 implementation.

## Baseline

- Base branch: `feature/career-profile-mvp`
- Baseline commit: `b422ecebce8506a9134f2e6087b9cbbe0f202ffc`
- Explorer branch: `feature/architecture-explorer`

The catalog describes the repository baseline, not a live runtime topology or health monitor. Source files remain authoritative.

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
