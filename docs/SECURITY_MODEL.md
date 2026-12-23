# Security Model and Release Gates

## Identity & access control

- Only operate the Catalyst CLI with the verified India (`IN`) account; never print tokens, personal emails, or secrets or persist them in source.
- The browser receives no admin credentials.
- `functions/campusync_api/index.js` initializes a `user`-scoped Catalyst session, enforces `assertTarget()` (`projectId === '61518000000112001'` and `environment === 'development'`) in both `health()` and `connect()` (`503` on mismatch), and calls `userManagement().getCurrentUser()` before reading application records. Inactive or missing memberships are denied (`401`/`403`).
- `CatalystAuthError` codes (`auth/invalid_credential`, missing/invalid credentials in `initialize()` or `getCurrentUser()`) map cleanly to `401 'Sign in required'`, while real SDK/network outages return `503`. Fixed `appName` strings are omitted to avoid container collisions.
- An approved coordinator maps verified Catalyst user IDs to local roles (`student`, `staff`, `coordinator`). Profile updates (`POST /profile`) modify only `name`.
- Demo role selection (`scripts/demo.mjs`, `POST /demo/:role`) exists strictly outside `functions/` and is never bundled or deployed to Catalyst (`DEMO_HITS=0`).
- **Remaining auth verification:** Confirm Catalyst Auth settings (public signup disabled, relative `/app/index.html` callback, revocation, session expiry, and initial user/role records) in the Console.

## Transport, browser & storage protection

- Same-origin requests only, requiring `Content-Type: application/json`, `X-Campusync: 1`, and `Sec-Fetch-Site` absent or `same-origin`. No permissive CORS headers are enabled.
- `helmet()` applies HTTP security headers on Express function responses.
- **Client CSP status (gap):** No CSP `<meta>` tag or custom response header is currently configured on Web Client Hosting (`client/index.html`, `client/public/client-package.json`). Configure and test a client CSP before Production rollout.
- Direct browser-role CRUD permissions on `CampusParts` and `CampusRevisions` must be disabled in Catalyst Console and verified with an authenticated non-admin user.
- Public signup should be disabled in Catalyst Authentication; account recovery stays in hosted Catalyst Auth. Confirm revocation, session expiry, and relative `/app/index.html` callback rules against the deployed environment.
- No file/attachment upload endpoint exists on the server. Venue CSV parsing happens **client-side** via PapaParse (`≤ 100 KB`, `≤ 100` rows); the server `POST /venues` endpoint accepts bounded JSON `rows` (`128kb` Express JSON limit).
- React escapes rendered text (no `dangerouslySetInnerHTML`).

## Rate limiting & API Gateway

- `express-rate-limit` (using `ipKeyGenerator`) enforces per-instance limits: **120 req/min** on `/health`, **120 req/min** before `connect(req)` (shielding `getCurrentUser()` from unauthenticated floods), and **20 req/min** per caller on `POST /sync`.
- Catalyst API Gateway is currently **`DISABLED`** (`catalyst.cmd apig:status`). Enable aggregate rate limiting and project restrictions at the gateway before any public or institutional rollout.

## AI safety

- Default SYNC uses offline regex + `chrono-node` (no outbound calls).
- Optional Gemini integration (`ALLOW_EXTERNAL_PROMPTS=yes`) must keep `store: false`, pass only the untrusted prompt, validate output with Zod, and never expose SQL, booking/confirm, account, or arbitrary HTTP tools to the model.
- `api.js` validates `prompt` (`longText(500)`), `external === true`, and `version` before calling `provider.classify()`, and guards `provider.classify()` with `if (u.role !== 'student')` so students never trigger paid external Gemini calls.

## Logging, audit & governance

- Every response includes `X-Request-ID` for correlation. Infrastructure logs should exclude prompts, user PII, and secrets.
- Successful domain mutations record `{ actor, action, resource, time, requestId, before, after, reason, ms, outcome }` inside the application snapshot. These rows are **not** tamper-proof against Catalyst administrators.
- Failed/denied attempts (`401`/`403`/`409`) are not yet persisted in an immutable audit log.
- Before institutional use, approve policies for retention, archival, redaction, deletion, backups, and denied-action logging.
