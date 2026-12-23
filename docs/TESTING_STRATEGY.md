# Testing Strategy

Campusync AI verifies scheduling correctness, authorization boundaries, concurrency/retry safety, UI accessibility, and live Catalyst `Development` readiness without modifying institutional records.

## Test layers

| Layer | Location / command | Purpose |
| --- | --- | --- |
| Build & typecheck | `npm.cmd run build` | Runs `tsc --noEmit` and `vite build client --base=./` into `client/dist/` |
| Function syntax | `node --check functions/campusync_api/*.js` | Verifies every server module parses cleanly |
| Core & HTTP integration | `npm.cmd test` (`node --test tests/*.test.mjs`) | Tests `scheduling.js`, `domain.js`, `sync.js`, `provider.js` (mocked), SQLite concurrency, and HTTP endpoints via `scripts/demo.mjs` |
| UI E2E & Accessibility | `npx.cmd playwright test` (`tests/ui.spec.ts`) | Uses installed Chrome against `scripts/local.mjs --test` on `127.0.0.1:5191` (`:memory:` SQLite), checking flows, reduced motion, overflow, and Axe `wcag2a`/`wcag2aa` |
| Live Development smoke | `node scripts/live.mjs https://campusync-ai-60081084498.development.catalystserverless.in` | Checks `/health`, `401` on `/state` and `/events`, landing page load, Axe, FAQ, and hosted login screen (no mutations) |
| Data Store uniqueness probe | `scripts/probe.ps1` + `scripts/probe.cjs` | Local CLI emulator-only test racing 6 concurrent inserts against `CampusIntegrityProbe.Trial` (never deploy) |

## Windows environment notes

- **Node version:** `AGENTS.md` and `functions/campusync_api/package.json` specify Node 24 (`"engines": {"node": "24.x"}`). On the audited machine, system `node -v` is `v26.15.1` and Node 24 was not found on `PATH`. Re-run build/tests on Node 24 once available.
- **Playwright in sandboxes:** Sandboxed `npx.cmd playwright test` fails when `http_proxy` intercepts `http://127.0.0.1:5191/` (returning HTTP `400`). Run Playwright outside the restricted proxy sandbox or unset proxy for loopback.
- **Playwright browser:** Uses `channel: 'chrome'` (`C:\Program Files\Google\Chrome\Application\chrome.exe`); no bundled `ms-playwright` binaries required.
- **Catalyst function package:** `functions/campusync_api/package.json` currently has no separate `test` script; backend tests live in root `tests/core.test.mjs`.

## Post-fix verification coverage matrix

Based on the post-fix QA and live `Development` verification recorded in [docs/IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) (`npm.cmd run build` exit 0, `node --check` 6/6 exit 0, `DEMO_HITS=0`, `WRITES_GATE_FALSE=1`, `npm.cmd test` **33/33 pass**, `npx.cmd playwright test` **3/3 pass** unsandboxed, `scripts/live.mjs` **exit 0**):

| Scenario | Current status | Notes / remaining gaps |
| --- | --- | --- |
| Concurrency | Partial | SQLite two-connection revision race and 10 overlapping HTTP `book` calls covered. Missing: Catalyst Data Store race (`CampusIntegrityProbe`), concurrent `approve`/`request`/`venues`, UI stale-version retry. |
| RBAC | Partial | `401` unauth (incl. `index.js` `CatalystAuthError` `auth/invalid_credential` check), student/staff `403`, student redaction (`users`, event `staff`, boolean `read`), deactivated user. Missing: Catalyst live authenticated user test, staff cross-owner edits, coordinator self-lockout. |
| Staff approval bypass | Partial | Staff `approve` returns `403`; UI hides `Confirm approval`. Missing: tampered `status` field, staff `reject`, cross-owner `requestId`. |
| AI authorization & safety | Improved | Unit/HTTP tests cover student `pending`, invalid `{action:'book'}`, `store:false`, `student` blocked from paid `provider.classify`, `admin` consent gate (`400`), staff `sync` move auth (`403`), and `longText(500)`. Missing: live Gemini call (unverified/disabled), indirect prompt injection. |
| Capacity constraint | Partial | Unit test covers overflow. Missing: HTTP `409` and UI validation tests. |
| Staff / group conflicts | Improved | Unit tests cover unavailable staff, staff overlap, mandatory group overlap, and non-blocking optional group overlap `warnings()`. Missing: `availability` `ensureSafe` `409` rollback test. |
| Venue maintenance / closure | Improved | Unit tests cover blocks, inactive venue, unknown `simulate.closed` (`404`), and non-string venue `row.id` (`400`). Missing: `venues` `ensureSafe` `409`, UI closure flow. |
| Reschedule approval | Partial | Change request → approve → alert → replay `409`, revised approval, reject, cancel, missing `requestId` (`400`). Missing: stale `base` rejection, intervening conflict, UI approve/reject/revise, calendar drag-drop rollback. |
| Failed write notifications | Partial | Multi-week conflict and failed CSV `venues` batch roll back full DB. Missing: `repo.save()` failure / >20 chunks live test, single failed op emits zero alerts. |
| Analytics accuracy | Weak | E2E checks `Total events` (zero-seat `N/A` guard and CSV export added). Missing: tests for remaining KPIs, seat demand %, booked hours, peak IST hour, filters, mean review time. |
| Demo isolation | Improved | `domain.empty()` starts empty; mock `readOnly:true` returns `423`; automated scan confirms `DEMO_HITS=0` and `WRITES_GATE_FALSE=1`; `index.js` auth check script passes. Missing: chunked Data Store gzip/reassembly unit tests. |
| Idempotency & retries | Improved | Replay returns `{replayed:true}`; canonical key-sorted JSON hashing; mismatched body returns `409`; missing `version` returns `400`. Missing: missing/invalid `Idempotency-Key`, cross-user isolation, concurrent duplicate key. |
| Reduced motion & a11y | Improved | Playwright Axe `wcag2a`/`wcag2aa` passes on desktop landing, desktop coordinator, desktop **Dark theme**, mobile reduced-motion landing (0 `<canvas>`, no overflow), and mobile student; `Requests` status tabs verified; live `scripts/live.mjs` Axe passes at `1360` and `390`. Missing: WebGL fallback & modal Axe checks. |
| Catalyst build & smoke | Improved | Vite `--base=./` build, `client-package.json`/`campus.webp`, `node --check`, `Development` redeploy (`exit 0`), and `scripts/live.mjs` (`exit 0`) all pass. Missing: local Node 24 runtime execution check. |

## Mandatory re-test checklist after backend/frontend changes

1. `node --check` on every `.js` file in `functions/campusync_api/`.
2. `npm.cmd run build` (verify zero TypeScript errors and clean `client/dist/` including `client-package.json` and `campus.webp`).
3. `npm.cmd test` (verify concurrency, retries, role boundaries, and read-only lock).
4. `npx.cmd playwright test` (verify landing, coordinator, staff, student, reduced motion, and Axe).
5. Before declaring `Development` ready, run `scripts/live.mjs` against the deployed `Development` URL after any redeploy.
6. Before enabling cloud writes, run `scripts/probe.ps1` and verify all concurrent isolated-writer trials insert exactly 1 row.
