# HTTP API Contracts

Cloud base: `/server/campusync_api/api/v1`. Local demo base: `/api/v1`. Use the authenticated session on the same origin.

## Transport & security headers

- Every response includes `X-Request-ID` (UUID) and `Cache-Control: no-store`.
- `POST` requests require `Content-Type: application/json`, `X-Campusync: 1`, and same-origin (`Sec-Fetch-Site` absent or `same-origin`).
- Body size limit: `128kb`.
- **Mutations** (every `POST` except `/simulate`) require:
  - `Idempotency-Key` header (UUID). An exact replay by the same actor returns `{ "replayed": true }`; reusing the same key with a different payload returns `409`.
  - Integer `version` matching current state version (stale version returns `409`; missing/invalid version returns `400`).
- `POST /simulate` does **not** require `Idempotency-Key` or `version`, and remains available in cloud read-only mode (`readOnly: true`).
- `POST /sync` and `POST /read` mutate state (`db.version`) in the current architecture and are therefore blocked with `423` while cloud `writesEnabled = false`.

## Error codes

| Status | Meaning |
| --- | --- |
| `400` | Request/schema validation error (Zod or invalid body) |
| `401` | Missing/unauthenticated Catalyst (or local demo) session |
| `403` | Inactive membership, role restriction, or unauthorized resource action |
| `404` | Unknown operation or missing target record |
| `409` | Stale `version`, idempotency key payload mismatch, duplicate record, conflict on approval/booking, or uncertain commit |
| `423` | Cloud `Development` write lock (`writesEnabled = false`) |
| `429` | Per-instance rate limit exceeded (120 req / 60s global & `/health`, 20 req / 60s per caller on `/sync`) |
| `503` | Storage/configuration unavailable, project/environment mismatch, pilot archive ceiling (>20 parts), or external AI disabled |

Error payloads include `{ "error": string, "requestId": string }`.

## Endpoints

| Method and path | Access | Fields or result |
| --- | --- | --- |
| `GET /health` | Cloud public | Verifies `projectId === '61518000000112001'` and `environment === 'development'` (503 on mismatch), caches result for 60s, returns `{ service, environment, writesEnabled, sdk, storage }` (`storage`: `"tables present"` or `"setup required"`). |
| `GET /state` | Active member | Role-filtered `{ me, version, events, requests, venues, users, departments, groups, weights, alerts, audit, chats, readOnly, external }`. |
| `GET /events` | Active member | Query params `q` (title substring, max 100 chars) and `page` (int ≥ 1, default 1). Chronological, 25 rows/page. Returns `{ page, total, events }`. |
| `POST /simulate` | Staff or coordinator | Read-only (no `version`/`Idempotency-Key`). Accepts: `{ data, target? }` (staff/coordinator); `{ batch: Event[] }` (coordinator only, 1–8 events); or `{ closed: venueId }` (coordinator only, simulated venue closure). |
| `POST /profile` | Active member | `{ name }` (updates own display name only; cannot alter role or groups). |
| `POST /read` | Active member | Marks own alerts and current upcoming reminders as read. |
| `POST /sync` | Active member | `{ prompt, external? }`. `external: true` required when Gemini provider is enabled. Tools restricted by role. Currently blocked (`423`) in read-only cloud mode. |
| `POST /request` | Staff or coordinator | `{ data, target?, requestId? }` to create/edit pending proposal (edit own pending only), or `{ target, kind: "Cancel", reason }` to request cancellation. |
| `POST /book` | Coordinator | `{ data, target? }` for direct create/update, or `{ target, kind: "Cancel", reason }` for cancellation. |
| `POST /approve` | Coordinator | `{ requestId, revised? }`. Revalidates `r.base === target.modified` and all occurrence constraints. Optional `revised` adjusts proposal while preserving original `r.data` and recording `approvedData` + `"Revise proposal"` audit entry. |
| `POST /reject` | Coordinator | `{ requestId, reason }`. Marks pending request `Rejected`, notifies owner, and audits reason. |
| `POST /availability` | Staff or coordinator | `{ blocks }` (UTC intervals). Fails `409` if any future assigned booking conflicts. |
| `POST /tasks` | Coordinator or assigned staff | `{ id, tasks: [{ name, done }] }` on a scheduled future event. |
| `POST /user` | Coordinator | Approved member record `{ id, name, role, active, groups }`. Cannot deactivate/demote self. |
| `POST /venues` | Coordinator | `{ rows }` (JSON array, 1–100 venue objects; include `id` to update an existing venue). CSV parsing is performed client-side before sending JSON. |
| `POST /departments` | Coordinator | `{ name }` (case-insensitive unique). |
| `POST /groups` | Coordinator | `{ name }` (case-insensitive unique). |
| `POST /policy` | Coordinator | `{ weights }` map for `Institutional`, `Placement`, `Academic`, `Department`, `Club`, `Informal` (ints 0–1000). |
| `POST /announce` | Coordinator | `{ text }` (broadcast alert to all active members). |

## Schemas & time conventions

- See `functions/campusync_api/scheduling.js` for authoritative Zod schemas (`event`, `venue`, `interval`, `weights`) and `client/src/core.ts` for TypeScript projections.
- All API timestamps are UTC ISO-8601 strings. Operating hours (`open`, `close`) are `HH:MM` in IST (`Asia/Kolkata`).
- `POST /simulate` (`{ data, target? }`) returns `{ issues, options, affected }`. Ordinary writes return `{ version, result? }`.
- Cloud mutations remain disabled (`423`) while `writesEnabled = false`.
- `sync`, `reject`, `Cancel`, and `announce` accept up to 500 characters via `longText(500)` (`scheduling.js`). Idempotency hashes use canonical key-sorted JSON.
- `GET /state` and `POST /simulate` redact `users` and event `staff` IDs for students, and omit `staff`/`groups` on `affected` entries for staff callers. `reminders[].read` is always a boolean.
