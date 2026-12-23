# Zoho Catalyst Setup (India DC)

This guide captures the verified Catalyst binding for Campusync AI and the Console-only checks still required before enabling cloud writes.

## Verified project binding

From `.catalystrc`, `catalyst.json`, and read-only CLI checks (`catalyst.cmd project:list`, `catalyst.cmd apig:status`):

| Setting | Verified value |
| --- | --- |
| Region / DC | India (`IN`) |
| Timezone | `Asia/Kolkata` |
| Project name | `Campusync-AI` (active, base) |
| Project ID | `61518000000112001` |
| Environment | `Development` (ID `60081084498`, `type: 3`) — **only** environment configured |
| Production environment | None configured |
| Dev domain ID | `50049358644` |
| Dev host | `https://campusync-ai-60081084498.development.catalystserverless.in` |
| Hosted client path | `GET /` redirects (`302`) to `/app/`; client source is `client/dist` (`homepage: "index.html"`) |
| Function target | `campusync_api` (`stack: "node24"`, `type: "advancedio"`, `execution.main: "index.js"`, `source: "functions"`) |
| API Gateway | `DISABLED` |
| CLI version | `1.30.0` (`catalyst.cmd`) |

> Never deploy to another project visible in the account, never modify paid resources, and never create/deploy to Production without explicit approval.

## CLI verification (read-only)

On Windows, use `catalyst.cmd` (not `.ps1` if blocked by execution policy). Note that inside restricted sandboxes, Catalyst CLI may fail with `EPERM` on its user config directory (`AppData\Roaming\zcatalyst-cli-nodejs\Config\zcatalyst-cli-v1.json`).

```powershell
catalyst.cmd whoami
catalyst.cmd project:list
catalyst.cmd apig:status
```

Verify active project is `Campusync-AI` (`61518000000112001`) and DC is `IN` before any cloud action. Note that CLI 1.30.0 has no `functions:list` subcommand; inspect functions with `catalyst.cmd functions --help` or the Catalyst Console.

## Live Development health verification

Confirmed post-redeploy (`catalyst.cmd deploy --only functions,client` exit `0`, `node scripts/live.mjs` exit `0`) against `https://campusync-ai-60081084498.development.catalystserverless.in`:

- `GET /server/campusync_api/api/v1/health` → `200` with `{"service":"campusync","environment":"Development","writesEnabled":false,"sdk":"connected","storage":"tables present"}` (`helmet` CSP/HSTS/XFO, `cache-control: no-store`, `x-request-id`, `ratelimit-policy: "120-in-1min"`)
- `GET /server/campusync_api/api/v1/state` → `401` (`application/json;charset=utf-8`)
- `GET /server/campusync_api/api/v1/events` → `401` (`application/json;charset=utf-8`)
- `GET /` → `302` → `/app/`; `GET /app/index.html` → `200` (`text/html;charset=UTF-8`)
- `GET /__catalyst/auth/login` → `200` (`text/html;charset=UTF-8`, title `Sign In`)
- `landing 1360` / `390` and `axe 1360` / `390` → **PASS** (`overflow: false`, `art: 1983`)

## Data Store tables (Console-only creation)

Schema creation is performed in **Catalyst Console → India → Campusync-AI → Development → Cloud Scale → Data Store**. Look up each exact name first; create only missing tables and never drop existing data.

| Table | Column | Type | Required constraints |
| --- | --- | --- | --- |
| `CampusParts` | `Payload` | Text | Mandatory. Base64 gzip chunk, ≤ 9,500 chars |
| `CampusRevisions` | `Revision` | BigInt | Mandatory, **Unique**, positive, monotonically increasing |
| `CampusRevisions` | `Parts` | Text | Mandatory. Ordered JSON list of `CampusParts` `ROWID` strings |

For the local emulator uniqueness probe only (never deploy):

| Table | Column | Type | Required constraints |
| --- | --- | --- | --- |
| `CampusIntegrityProbe` | `Trial` | BigInt | Mandatory, **Unique** |

Remove all direct `select`, `insert`, `update`, and `delete` permissions on `CampusParts` and `CampusRevisions` for browser-accessible roles so only the trusted `campusync_api` function accesses them.

## Function environment variables

Configure in Catalyst Console (do **not** commit real values or put them in `catalyst-config.json`):

| Variable | Purpose | Default / current guidance |
| --- | --- | --- |
| `CAMPUSYNC_OWNER_ID` | Initial coordinator Catalyst user ID (5–30 digits) used when `CampusRevisions` is empty | Required before first institutional write |
| `CAMPUSYNC_WRITES` | Secondary write gate; must equal `verified` to enable cloud mutations | `disabled` (also blocked by hardcoded `writesEnabled = false` in `index.js`) |
| `ALLOW_EXTERNAL_PROMPTS` | Set to `yes` only with explicit approval to send prompts to Gemini | `no` |
| `GEMINI_MODEL` | Gemini model ID (only when external prompts enabled) | empty |
| `GEMINI_API_KEY` | Gemini API key secret (function env only) | empty |

No Catalyst Mail SDK integration exists in `functions/campusync_api/*.js`.

## Remaining Console-only verification blockers

CLI 1.30.0 cannot inspect these remotely; verify directly in the Catalyst Console:

1. Confirm `CampusRevisions.Revision` is strictly `BigInt`, **mandatory**, and **unique**, and `CampusParts.Payload` is `Text` and **mandatory**.
2. Confirm table permissions deny direct browser-role CRUD on `CampusParts` and `CampusRevisions`.
3. Run `scripts/probe.ps1` (emulator-only, uses `.local/probe/`) against `CampusIntegrityProbe` and record concurrency/uniqueness outcomes.
4. Confirm remote function environment variables (`CAMPUSYNC_OWNER_ID`, `CAMPUSYNC_WRITES`, AI vars) match policy.
5. Confirm Catalyst Authentication settings: public signup disabled, hosted login active, allowed callback paths match same-site relative `/app/index.html`, and initial test user(s) configured.
6. Confirm Mail sender status (unused today; keep unconfigured unless approved).
7. Confirm whether `.catalystrc` (non-secret IDs only) should remain untracked/gitignored or be committed.

## `.catalystrc` safety note

`.gitignore` ignores `.catalyst/` (directory) but not `.catalystrc` (file). Verified `.catalystrc` contains only project ID, domain ID, environment ID, name, and timezone (`Asia/Kolkata`) — no tokens, emails, or secrets. Record an explicit team decision before the initial Git commit.
