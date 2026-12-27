# Workstream 1 — Platform Foundation

**Branch:** `feature/development-phase-1-2`  
**Scope:** PF-01 through PF-05  
**Status:** Implementation committed; local Docker build, CI and cross-device acceptance must be recorded separately when actually run.

This record documents the Workstream 1 changes. It deliberately distinguishes code present in the branch from validation that still needs execution.

## PF-01 — Shared authenticated application shell

### Implemented
- Root layout mounts `AuthenticatedShell` around application routes.
- Public routes `/` and `/register` bypass the authenticated shell.
- Authenticated routes share the workspace sidebar, top bar, account menu and sign-out action.
- Active navigation is derived from the current pathname.
- Mobile navigation can be opened and closed.
- The Career Companion is mounted once from the authenticated shell.
- Existing route URLs and page content are retained; legacy page-level workspace navigation is hidden within the shared shell.

### Navigation ownership for learning areas
Architecture Explorer (`/architecture`) has its own dark engineering navigation. The Engineering Library (`/architecture/mastery` and nested routes) has its own learning header and navigation model. The global workspace sidebar and top bar are therefore suppressed on `/architecture/**` routes to avoid rendering two competing navigation shells. Session verification remains active.

### Relevant source
- `frontend/app/layout.tsx`
- `frontend/app/ui/AuthenticatedShell.tsx`
- `frontend/app/ui/authenticated-shell.css`
- `frontend/app/architecture/page.tsx`
- `frontend/app/architecture/mastery/page.tsx`

## PF-02 — Authentication foundation

### Implemented
- `frontend/proxy.ts` checks for the session cookie before allowing protected page navigation.
- The authenticated shell calls `/api/auth/me` to verify the current session.
- A 401 response redirects to the public entry route.
- A session-verification/network failure is displayed as an unavailable state with a retry action.
- Sign-out calls the backend logout endpoint and returns the browser to the public entry route.

### Security boundary and limitations
- The Next.js proxy checks cookie presence only; it does not validate the JWT signature or authorization claims.
- FastAPI remains the authoritative authentication and resource-authorization boundary.
- This workstream does not implement password reset, CSRF protection, session revocation, login rate limiting or complete OAuth hardening. Those belong to the dedicated authentication/security workstream.

## PF-03 — Centralized frontend API client

### Implemented
- `frontend/app/lib/api.ts` provides `apiFetch`, `apiJson` and normalized `ApiError` handling.
- Requests use same-origin `/api`, include credentials and default to `cache: "no-store"`.
- The Next.js rewrite in `frontend/next.config.mjs` forwards `/api/:path*` to the API service inside the Compose network.
- Login, registration, welcome, R1, target-role, learning-analytics and authenticated-shell callers were migrated to the shared client.

### Remaining validation
- Verify every remaining frontend API call uses the intended shared path and credentials behavior.
- Validate OAuth callback redirects in laptop and iPad/LAN scenarios; this was not established by the code changes listed above.

## PF-04 — Reusable UI foundation

### Implemented
- `frontend/app/ui/PageStates.tsx` provides reusable loading, empty, error and status-message components.
- Shared shell styles include focus-visible treatment, responsive layout and reusable state styling.
- R1 and target-role pages use shared state components for selected loading, empty and error cases.

### Scope limitation
Not every legacy page has been migrated to the shared state components. Page-specific styling and state handling may remain.

## PF-05 — Regression and release verification

### Repository changes
- `.github/workflows/r1-validation.yml` includes the Workstream 1 branch in its push triggers.
- The workflow includes frontend lint and production-build steps in addition to the existing backend, Docker, migration and application validation steps.
- The workflow's presence is not evidence that the latest run passed.

### Acceptance checks to execute and record
- [ ] Frontend lint and production build pass locally.
- [ ] GitHub Actions for the exact PR head commit pass.
- [ ] Desktop sign-in, navigation and sign-out.
- [ ] iPad/LAN sign-in and navigation.
- [ ] R1 resume upload, processing and career-profile review.
- [ ] R2 target-role assessment.
- [ ] Architecture Explorer and Engineering Library render without the duplicate global navigation shell.
- [ ] Existing URLs and page content remain accessible.

## Known follow-ups

- Validate the new navigation suppression at desktop and mobile breakpoints.
- Check page-specific styles for layout assumptions previously supplied by the global shell.
- Complete the Workstream 7 authentication hardening items separately.
- Update this record with actual CI run identifiers and manual acceptance results; do not mark unchecked items as passed.

## Workstream 1 completion rule

Workstream 1 is not considered accepted solely because the code is committed. Acceptance requires successful build/CI evidence and the manual regression checks above.
