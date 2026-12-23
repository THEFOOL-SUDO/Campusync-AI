# Persistence and Schema

The cloud adapter is a bounded pilot, deliberately locked against all institutional writes (`writesEnabled = false` in `functions/campusync_api/index.js`). Data Store table creation is Console-only; CLI `ds:import` loads rows into existing tables. Reference: [Zoho Catalyst Data Store columns documentation](https://docs.catalyst.zoho.com/en/cloud-scale/help/data-store/columns/).

## Verified table setup (`Campusync-AI`, `Development`, India DC)

Live `GET /server/campusync_api/api/v1/health` confirms both application tables (`CampusParts` and `CampusRevisions`) are now **present** in `Development`. Column types, mandatory flags, uniqueness constraints, and table permissions still require **Console verification** (CLI 1.30.0 cannot inspect them remotely).

| Table | Column | Type | Required constraints |
| --- | --- | --- | --- |
| `CampusParts` | `Payload` | Text | Mandatory. Base64 gzip chunk, ≤ 9,500 characters |
| `CampusRevisions` | `Revision` | BigInt | Mandatory, **unique**, positive, monotonically increasing |
| `CampusRevisions` | `Parts` | Text | Mandatory. Ordered JSON list of `CampusParts` `ROWID` strings |

Local CLI emulator-only uniqueness test table (used by `scripts/probe.cjs` and `scripts/probe.ps1`; **never** deployed):

| Table | Column | Type | Required constraints |
| --- | --- | --- | --- |
| `CampusIntegrityProbe` | `Trial` | BigInt | Mandatory, **unique** |

Remove direct `select`, `insert`, `update`, and `delete` permissions for all browser-accessible roles on `CampusParts` and `CampusRevisions`. Access only through the trusted `campusync_api` function.

## Publication protocol (pilot design)

1. Read the highest `Revision` with `SELECT * FROM CampusRevisions ORDER BY Revision DESC LIMIT 1`.
   - Note: `Revision` **must** be numeric (`BigInt`) — string storage would sort lexicographically and break revision loading.
2. Fetch referenced `CampusParts` rows in order, concatenate `Payload`, base64-decode, gunzip, and assert `db.version === Number(Revision)`.
3. Mutate an isolated in-memory snapshot, validate `version` and every occurrence constraint, then stage gzipped base64 chunks (≤ 9,500 chars each; hard cap **20 parts** ≈ 142 KB gzipped — exceeding it returns `503 'Archive required'`).
4. Publish `Parts` IDs under `Revision = previous + 1` with a single `insertRow`. A competing writer must lose that unique insert for this protocol to be safe.
5. **Current gap vs target design:** On `Revision` insert failure, `index.js` attempts `deleteRow` cleanup of staged `CampusParts` rows and maps unique/duplicate errors to `409` (other storage errors return `503`), rather than automatically reloading and reconciling by actor, idempotency key, and payload digest. `Revision` integer validity and `Parts` array shape are verified on load.

Zoho documents [column uniqueness](https://docs.catalyst.zoho.com/en/cloud-scale/help/data-store/columns/) and a [10,000-character Text limit](https://docs.catalyst.zoho.com/en/faq/cloud-scale/datastore-char-limit/), which alone do not establish concurrent isolation or read-after-write guarantees. Before enabling writes:
- Verify `CampusRevisions.Revision` is `BigInt` + `mandatory` + `unique` in Console.
- Run `scripts/probe.ps1` and verify concurrent isolated writers produce strictly 1 row per trial.
- Obtain documented conditional-insert / isolation semantics (or move to a single fenced writer / normalized DB).

## Logical records

- **Users:** keyed by Catalyst user ID (`5–30` digits in cloud; role strings in local demo) with `name`, `role`, `active`, `groups`, `blocks` (UTC exclusion intervals), and optional `read` reminder IDs.
- **Departments & groups:** unique strings (case-insensitive check).
- **Venues:** UUID `id`, `name` (case-insensitive unique), `type`, `location`, `floor`, `access`, `capacity`, `facilities`, `open`/`close` (`HH:MM` IST), `department`, `active`, and `blocks` (UTC intervals).
- **Events:** UUID `id`, `series`, `title`, `description`, `department`, `organizer`, `category`, `start`/`end` (UTC ISO), `people`, `staff` IDs, `groups`, `facilities`, `venue` ID, `buffer`, `mandatory`, `weeks` (stored as `1` per confirmed occurrence), `priorityNote`, `status` (`Scheduled`/`Cancelled`), `reason`, `owner`, `tasks`, `created`, `modified`.
- **Requests:** UUID `id`, `owner`, `kind` (`Create`/`Change`/`Cancel`), optional `target` event ID, optional `base` (`target.modified`), `data` (original proposed event), optional `approvedData` (when revised at approval), optional `reason`, optional `firstConflict`, `created`, optional `closed`, `status` (`Pending`/`Approved`/`Rejected`).
- **Alerts:** UUID `id`, `to` user ID, `text`, `time`, `read`. (Upcoming 24h reminders are synthesized on read in `view()`.)
- **Audit:** `actor`, `action`, `resource`, `time`, `requestId`, `before`, `after`, optional `reason`, `ms`, `outcome`.
- **Chats:** `owner`, `time`, `prompt`, `text`, `tools`, and optional proposal payload (`data`, `target`, `options`, `issues`, `affected`, `events`).
- **Idempotency keys:** `{ key, id, hash }` pairing caller actor and UUID key with SHA-256 digest of `[op, body]`.

## Local demo DB & scale path

`scripts/demo.mjs` uses `node:sqlite` (`.local/demo.sqlite`, or `:memory:` for `--test`) with `CREATE TABLE IF NOT EXISTS snapshots(version INTEGER PRIMARY KEY, data TEXT NOT NULL)`. Each commit runs `INSERT OR IGNORE` and asserts `changes === 1` (`409` otherwise).

For institutional growth beyond the 20-part single-blob pilot ceiling, split immutable change/audit records from normalized, indexed projections (users, venues, occurrences, staff/group links, requests, chats, inbox) and define approved retention, encryption, archival, and backup policies. No such migration has been applied.
