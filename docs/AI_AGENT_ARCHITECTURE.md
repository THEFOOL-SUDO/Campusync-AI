# SYNC AI Agent Architecture

## Default offline mode

`functions/campusync_api/sync.js` classifies prompts locally using an allowlist and `chrono-node` in IST (`timezone: 330`, `forwardDate: true`). Supported intents:

- `events` — upcoming scheduled events (all roles)
- `availability` — room recommendations and ranked slots (staff & coordinator)
- `move` — reschedule proposal for an existing event matched by title (staff & coordinator)
- `explain` — explanation for the caller's most recent proposal (staff & coordinator)
- `pending` — pending approval queue summary (coordinator only)
- `conflicts` — conflict checks across pending non-cancel requests (coordinator only)

Every response emits `get_current_user_context` first, followed by the exact read/planning tool names actually executed (e.g., `get_events`, `get_venue_details`, `check_venue_availability`, `rank_schedule_alternatives`, `get_pending_approvals`, `detect_scheduling_conflicts`, `explain_recommendation`).

English parsing is bounded: users must verify extracted times, attendance, department (defaults to `db.departments[0]`), category (`Academic`), and buffer (`0`). Because `move` currently matches event titles as a case-insensitive substring of the prompt, users should include the exact event title and review the matched target before submitting.

## Optional Gemini adapter

`functions/campusync_api/provider.js` wraps the Google Gen AI SDK (`@google/genai`) Interactions API with:
- `store: false` (no server-side prompt retention)
- 8-second HTTP timeout
- JSON schema structured output restricted to `{ action, people?, title? }`
- Prompt-only input (no database records or user directory sent)

The server re-validates returned JSON with Zod (`intent`), then executes the same permission checks and deterministic `scheduling.js` engine as local classification. No SQL, booking/confirmation, account, or arbitrary HTTP tool is ever exposed to the model.

## Persistence & cloud read-only behavior

- `POST /api/v1/sync` records the chat message, executed tool list, and optional proposal in `db.chats`, logs an audit row, and increments `db.version`.
- Because `writesEnabled = false` on the current `Development` deployment, `POST /api/v1/sync` returns `423` in cloud read-only mode (simulations via `POST /api/v1/simulate` remain available).

## Governance & external prompt gate

Keep `ALLOW_EXTERNAL_PROMPTS=no` by default. Before enabling Gemini, review model availability, regional processing, privacy/data-processing terms, contract, and budget, then configure `GEMINI_MODEL`, `GEMINI_API_KEY`, and `ALLOW_EXTERNAL_PROMPTS=yes` exclusively in Catalyst function environment secrets. No client-side key is required. External Gemini inference is currently **unverified** live (only mocked in `tests/core.test.mjs`). Zia and QuickML are not enabled.

## Human-in-the-loop confirmation

SYNC never books or modifies an event directly. A staff member or coordinator opens the returned proposal in the `Editor`, runs a fresh `/simulate` check, and explicitly submits for approval (staff) or confirms (coordinator). The server revalidates `version` and every constraint before committing.

## Hardening & resolved audit items

- `api.js` validates `prompt` (`longText(500)`), `external === true`, and `version` before calling `provider.classify()`, and guards `provider.classify()` with `if (u.role !== 'student')` so students never trigger paid Gemini calls (they fall back to deterministic `local()` parsing).
- `provider.js` passes guidance via `system_instruction`, enforces `minimum`/`maximum` on `people` and `maxLength` on `title` in the response schema, wraps `JSON.parse` with a structured `502` error on empty/malformed output, and validates output with Zod.
- `sync.js` fixes `local()` regex priority, whitespace `title` handling, staff `move` ownership checks (`403`), prevents `...base` from overwriting newly parsed `facilities`/`venue`, uses word-boundary matching for short venue labels, and returns structured `events`/`requests`/`conflicts` details.
- `Workspace.tsx` requires an explicit external-processing consent checkbox when `s.external` is true.
- Minor non-blocking note: when `provider.enabled()` is true, `student` `sync` requests still currently check `b.external === true` before skipping `provider.classify()`.
