# Campusync AI — Project Blueprint

## Vision & goal

Provide one shared, conflict-aware campus event schedule serving **students**, **staff**, and **coordinators** on Zoho Catalyst (India DC), combining deterministic scheduling validation, human-reviewed approvals, what-if simulation, audit history, notifications, analytics, and the **SYNC** planning assistant.

## Core principles

1. **Deterministic constraints first:** Capacity, facilities, IST operating hours, setup buffers, venue maintenance, staff availability, and mandatory student-group overlaps are checked identically for simulation and commit.
2. **Human review mandatory:** Neither drag-and-drop gestures nor SYNC proposals directly mutate confirmed bookings. Staff submit requests; coordinators explicitly confirm, adjust, or reject.
3. **Server-verified identity & strict separation:** Only Catalyst-verified sessions are trusted in cloud mode. Local demo auth and seed data (`scripts/demo.mjs`, `scripts/local.mjs`) never enter `functions/` or `client/dist/`.
4. **Fail closed on storage uncertainty:** Live cloud writes stay locked (`writesEnabled = false`) until Data Store uniqueness and concurrency guarantees are proven.

## Role matrix

| Capability | Student | Staff | Coordinator |
| --- | :---: | :---: | :---: |
| View campus-wide & matching group events | Yes | Yes | Yes |
| Upcoming 24h reminders & inbox | Yes | Yes | Yes |
| Update own display name | Yes | Yes | Yes |
| SYNC upcoming-event queries | Yes | Yes | Yes |
| View venues & run slot simulations | — | Yes | Yes |
| Create/edit/cancel own booking requests | — | Yes | Yes |
| Manage own availability blocks & assigned tasks | — | Yes | Yes |
| SYNC availability/move/explain proposals | — | Yes | Yes |
| Direct booking/edit/cancel | — | — | Yes |
| Approve/revise/reject requests | — | — | Yes |
| Batch & venue-closure simulations | — | — | Yes |
| Manage venues (incl. CSV import), departments, groups, users, policy, announcements | — | — | Yes |
| Reports & audit log | — | — | Yes |

## Delivery phases

- **Phase 0:** India DC Catalyst CLI login, project binding (`Campusync-AI`, `61518000000112001`), Node 24 Advanced I/O + Vite web client scaffolding.
- **Phases 1–3:** Foundation, server-verified identity, RBAC, venues, departments, groups, users, and records.
- **Phases 4–5:** Scheduling engine, concurrency/idempotency, requests, approvals/revisions/rejections/cancellations, audit & notifications.
- **Phases 6–8:** SYNC offline parser + optional Gemini adapter, reporting/analytics, landing page (CAMPUSYNC Experience 1.0), animations, accessibility, dark mode.
- **Phases 9–10:** Fix audit defects, test across Node 24 / Playwright / live `Development`, verify Data Store integrity probe, and gate any Production release behind explicit approval.

## Key acceptance criteria

- Simultaneous overlapping booking attempts confirm at most one booking; retries with identical `Idempotency-Key` deduplicate and mismatched payloads return `409`.
- Students and staff cannot bypass coordinator approval or view restricted records/audit logs.
- Failed writes and conflicting recurrences commit no partial events, alerts, or audit entries.
- SYNC never commits bookings directly, never fabricates availability, and respects role boundaries.
- Mobile and reduced-motion views disable WebGL particles, avoid horizontal overflow, and pass Axe `wcag2a`/`wcag2aa`.
- Analytics derive strictly from actual stored records (no invented stats).

See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for current checkpoints, evidence, and blockers.
