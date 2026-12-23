# Low-Level Design & Implementation Map

## Client (`client/`)

- `client/index.html` — Vite SPA entry, preloads `./campus.webp`.
- `client/public/client-package.json` — Catalyst Web Client Hosting metadata (`homepage: "index.html"`).
- `client/src/main.tsx` — Landing page (`Landing`), `Brand`, `Modal` (native `<dialog>`), `App` shell, 30s visible-tab polling, lazy-loading for `Workspace` and `Pollen`, and local demo vs `@zcatalyst/auth/web` login/logout.
- `client/src/core.ts` — Shared TypeScript types (`Role`, `User`, `Venue`, `Booking`, `Request`, `Plan`, `State`), API base routing (`''` in dev vs `'/server/campusync_api'` in production build), `call()`, IST/UTC helpers (`local`, `utc`, `fmt`), and `fresh()`.
- `client/src/Workspace.tsx` — Sidebar shell, role-gated navigation, Overview KPIs, `Ctrl+K` search modal, Calendar host, Requests queue + batch simulation, Venues list + closure simulation + PapaParse CSV import modal, People/Departments/Groups, SYNC chat UI, Inbox, Audit viewer, Settings (profile, theme, graphics quality, display timezone, availability, priority weights).
- `client/src/Editor.tsx` — Reusable inputs (`Input`, `Pick`, `Times`, `Blocks`), `Options` conflict/alternative cards, two-step booking/request/revise `Editor`, `VenueEdit`, and `Member` access editor.
- `client/src/Calendar.tsx` — Lazy FullCalendar wrapper (MIT v6 `dayGrid`, `timeGrid`, `multiMonth`, `interaction` plugins). Immediately calls `x.revert()` on drag/resize and routes the proposed edit into `Editor`.
- `client/src/Reports.tsx` — `metrics()` KPI derivation (single source of truth for Overview and E2E checks) and IST-filtered demand, booked-hours, staff, department, and review-time cards.
- `client/src/Magnet.tsx` — React Bits Magnet spring wrapper (see [REACT_BITS_LICENSE.md](REACT_BITS_LICENSE.md)).
- `client/src/Pollen.tsx` — Lazy Three.js transparent WebGL2 particle canvas (`70` points in Balanced, `190` in Immersive, skipped in Performance/touch/reduced motion).
- `client/src/style.css` — Design tokens, light/dark themes, responsive breakpoints, CSS transitions/animations, print rules, FullCalendar theming.

## Server (`functions/campusync_api/`)

- `index.js` — Catalyst-only entrypoint. Hardcodes `writesEnabled = false`. Implements `health(req)` (project/env check + 60s cached `getAllTables()` check), `repository(app)` (gzipped base64 chunked `CampusParts`/`CampusRevisions` adapter, 20-part cap), and `user`-scoped auth + `admin`-scoped Data Store connection factory.
- `api.js` — Express 5 router under `/api/v1`. Applies `helmet()`, `X-Request-ID`, `Cache-Control: no-store`, `128kb` JSON parser, origin/custom-header check, `express-rate-limit` (100/min), idempotency key SHA-256 check, optimistic `version` check, read-only `423` gate (exempting `/simulate`), optional Gemini classification hook, and JSON error handler.
- `domain.js` — Pure-ish domain transitions (`empty`, `user`, `visible`, `view`, `apply`, `simulate`, `check`). One pending request per proposal with `base = target.modified` check on approval; optional `revised` approval adjustment preserving original `r.data`; rejection with reason; cancellation keeping record + reason; `ensureSafe()` guard against breaking future scheduled bookings on availability/user/venue changes.
- `scheduling.js` — Framework-free Zod schemas (`event`, `venue`, `interval`, `label`, `list`, `weights`) and conflict/planning engine. Compares half-open intervals extended on both sides by `buffer` minutes. Checks active venue, capacity, facilities (case-insensitive), IST operating hours including buffers, venue maintenance blocks, department, active non-student staff & blocks, groups, venue bookings, staff overlaps, and mandatory group overlaps.
  - Planner searches up to **12 weeks** across active venues at offsets `[0, 30, -30, 60, -60, 120, -120, 180, 240, 1440, 2880, 4320, 10080]` minutes.
  - Score (lower wins): `|delta| * 2 + (100 * spare / capacity) + (homeDept ? 0 : 10) + (sameVenue ? 0 : 15)`. Returns top **6** options. Bounded heuristic (no global completeness guarantee).
  - Priority weights order the review queue and flag lower-weight blockers in `affected` with a suggested single-move `alternative` (`planMove()`). Applying any relocation requires explicit coordinator review and confirmation.
- `sync.js` — Offline rule-based intent parser (`chrono-node`, IST `+330m`), Zod intent validator, role-gated read/planning tools (`get_current_user_context`, `get_events`, `get_pending_approvals`, `detect_scheduling_conflicts`, `explain_recommendation`, `get_venue_details`, `check_venue_availability`, `rank_schedule_alternatives`). Produces proposals only; never commits bookings.
- `provider.js` — Optional `@google/genai` Interactions API adapter (`store: false`, 8s timeout, JSON schema output). Inactive unless `ALLOW_EXTERNAL_PROMPTS=yes`, `GEMINI_API_KEY`, and `GEMINI_MODEL` are all set.

## Scripts & tests

- `scripts/demo.mjs` — Local-only synthetic seed data and `node:sqlite` snapshot repository + loopback cookie login (`/demo/:role`). Never deployed.
- `scripts/local.mjs` — Vite middleware dev server mounting `demo.mjs` (`.local/demo.sqlite`, or `:memory:` on port `5191` with `--test`).
- `scripts/live.mjs` — Non-mutating live `Development` smoke verifier (API checks + Playwright landing, Axe, hosted login).
- `scripts/probe.cjs` & `scripts/probe.ps1` — Emulator-only `CampusIntegrityProbe` concurrent uniqueness test (copies into ignored `.local/probe/`; never deployed).
- `tests/core.test.mjs` — `node:test` unit and HTTP integration suite.
- `tests/ui.spec.ts` — Playwright E2E + Axe `wcag2a`/`wcag2aa` suite (`playwright.config.ts`).

> **Note:** Concrete pre-fix bugs identified across `client/`, `functions/campusync_api/`, and `scripts/` are tracked in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).
