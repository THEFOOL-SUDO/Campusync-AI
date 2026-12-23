# Campusync AI

Unified campus event scheduling, venue allocation, conflict detection, coordinator approval workflow, and **SYNC** assistant — built for Zoho Catalyst (India DC).

> **Current deployment status:** Live `Development` environment (`campusync-ai-60081084498.development.catalystserverless.in`) is deployed and **read-only** (`writesEnabled: false`). See [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) for verified evidence and remaining blockers.

## Architecture at a glance

- **Client (`client/`):** React 19, TypeScript, Vite (`--base=./`), FullCalendar (MIT v6 plugins), Lucide icons, PapaParse (client-side venue CSV import), and a decorative Three.js WebGL particle layer with reduced-motion and static fallback. Built output goes to `client/dist/` for Catalyst Web Client Hosting.
- **API (`functions/campusync_api/`):** Node.js 24 Advanced I/O function using Express 5, Helmet, `express-rate-limit`, Zod 4, `chrono-node`, `zcatalyst-sdk-node`, and optional `@google/genai`.
- **Local demo (`scripts/local.mjs`, `scripts/demo.mjs`):** Loopback-only synthetic workspace backed by `node:sqlite` (`.local/demo.sqlite`, excluded from Git and Catalyst deployment).
- **Cloud persistence:** Bounded pilot design using Catalyst Data Store tables `CampusParts` and `CampusRevisions` behind a hardcoded write lock (`writesEnabled = false` in `functions/campusync_api/index.js`).

## Roles

| Role | Capabilities |
| --- | --- |
| **Student** | Read-only view of campus-wide and matching student-group events, upcoming reminders, inbox, profile, and read-only SYNC upcoming-event queries. |
| **Staff** | All student capabilities plus venue browsing, conflict simulation, creating/editing/cancelling own event requests, availability blocks, assigned event preparation checklists, and SYNC planning proposals. Cannot directly confirm bookings. |
| **Coordinator** | Full schedule control: direct booking/edit/cancel, approving/rejecting/revising staff requests, batch and venue-closure simulations, venues/CSV import, departments, groups, member access, priority policy, announcements, reports, and audit logs. |

## Prerequisites

- **Node.js 24.x** (required by `AGENTS.md`, `functions/campusync_api/package.json`, and Catalyst `stack: "node24"`). Note: on the audited Windows machine, system `node -v` is `v26.15.1` and Node 24 is not yet on `PATH` — see [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md).
- **Windows:** use `npm.cmd` and `catalyst.cmd` if PowerShell execution policy blocks `.ps1` shims.
- **Two lockfiles:** root `package-lock.json` and `functions/campusync_api/package-lock.json`. Do not mix or delete them.
- **Zoho Catalyst CLI 1.30.0** (only required for cloud inspection or deployment to `Development`).

## Quick start (local demo)

```powershell
# Install dependencies if needed (preserves the two lockfiles)
npm.cmd ci
cd functions\campusync_api; npm.cmd ci; cd ..\..

# Run local demo server (synthetic SQLite DB in .local/demo.sqlite)
npm.cmd run dev
```

Open `http://127.0.0.1:5173` and choose a local demo role (`coordinator`, `staff`, or `student`). Local demo code and seed data live strictly in `scripts/demo.mjs` and `scripts/local.mjs` and are never deployed to Catalyst.

## Verification commands

```powershell
npm.cmd run build          # TypeScript check + Vite build into client/dist
npm.cmd test               # Node unit & HTTP integration tests (tests/core.test.mjs)
npx.cmd playwright test    # E2E + Axe accessibility tests (tests/ui.spec.ts, uses Chrome)
```

For syntax checks on the Catalyst function:

```powershell
Get-ChildItem functions\campusync_api\*.js | ForEach-Object { node --check $_.FullName }
```

See [docs/TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md) for coverage details and known gaps (including sandbox proxy notes for Playwright).

## Repository layout

```text
client/                    React 19 + Vite frontend (outputs to client/dist)
  public/                  Static assets copied to dist (campus.webp, client-package.json)
  src/                     App entry, Workspace, Calendar, Editor, Reports, Magnet, Pollen, CSS
functions/campusync_api/   Catalyst Node 24 Advanced I/O function (no demo/seed imports)
scripts/                   Local demo server, live smoke check, and Data Store integrity probe
tests/                     node:test core/HTTP suite and Playwright E2E/Axe suite
docs/                      Architecture, contracts, security, Catalyst setup, status, logs
.catalystrc                Project/domain/env IDs only (no tokens or secrets)
catalyst.json              Catalyst deploy targets (campusync_api, client/dist)
.env.example               Function environment variable template
```

## Documentation index

- [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) — Current status, verified evidence, and blockers
- [docs/PROJECT_BLUEPRINT.md](docs/PROJECT_BLUEPRINT.md) — Product scope, roles, and acceptance criteria
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System architecture overview
- [docs/HLD.md](docs/HLD.md) — High-level design and trust boundaries
- [docs/LLD.md](docs/LLD.md) — File-level implementation map and scheduling heuristics
- [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) — Catalyst Data Store pilot tables, SQLite demo DB, and logical records
- [docs/API_CONTRACTS.md](docs/API_CONTRACTS.md) — HTTP endpoints, headers, error codes, and payload contracts
- [docs/SECURITY_MODEL.md](docs/SECURITY_MODEL.md) — Auth, RBAC, headers, rate limiting, and release gates
- [docs/AI_AGENT_ARCHITECTURE.md](docs/AI_AGENT_ARCHITECTURE.md) — SYNC local parser and optional Gemini adapter
- [docs/UI_DESIGN_SYSTEM.md](docs/UI_DESIGN_SYSTEM.md) — Visual tokens, typography, responsiveness, and IST rules
- [docs/ANIMATION_SYSTEM.md](docs/ANIMATION_SYSTEM.md) — CSS motion, Magnet, WebGL Pollen, and reduced motion
- [docs/CATALYST_SETUP.md](docs/CATALYST_SETUP.md) — Verified India DC project binding, tables, and Console checks
- [docs/TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md) — Unit, integration, E2E, Axe, and live verification
- [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) — Safe Development deploy workflow and Production gates
- [docs/DECISION_LOG.md](docs/DECISION_LOG.md) — Recorded architecture and platform decisions
- [docs/FUTURE_ENHANCEMENTS.md](docs/FUTURE_ENHANCEMENTS.md) — Explicitly excluded scope
- [docs/REACT_BITS_LICENSE.md](docs/REACT_BITS_LICENSE.md) — License notice for `Magnet.tsx`
