# Deployment Guide

This guide covers safe deployment to the Zoho Catalyst **Development** environment and the explicit gates required before enabling cloud writes or considering Production.

## Non-negotiable guardrails

- Never deploy local demo code (`scripts/demo.mjs`, `scripts/local.mjs`, `node:sqlite`, or synthetic seed data) or `scripts/probe.cjs`.
- Never commit credentials, tokens, or `.env` files.
- Always verify **region (`IN`)**, **project (`Campusync-AI`, `61518000000112001`)**, and **environment (`Development`, `60081084498`)** before deploying.
- Keep `writesEnabled = false` in `functions/campusync_api/index.js` until Data Store concurrency/uniqueness guarantees are verified.
- Obtain **explicit user approval** before activating any paid resource, enabling external Gemini prompts, creating a Production environment, or deploying to Production.

## Pre-deploy checks

1. Verify Node 24 is used where required (see [docs/IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for the current Windows Node 26 vs 24 gap).
2. Confirm clean lockfiles: root `package-lock.json` and `functions/campusync_api/package-lock.json`.
3. Confirm `catalyst.json` targets only `campusync_api` (`source: "functions"`) and `client/dist`, and no demo/probe/test files live inside `functions/campusync_api/`.
4. Confirm `functions/campusync_api/catalyst-config.json` has `stack: "node24"`, `type: "advancedio"`, and empty `env_variables: {}` (no secrets).
5. Run local verification:
   ```powershell
   Get-ChildItem functions\campusync_api\*.js | ForEach-Object { node --check $_.FullName }
   npm.cmd run build
   npm.cmd test
   npx.cmd playwright test
   ```
6. Verify `client/dist/` contains `index.html`, `client-package.json`, `campus.webp`, and `assets/`.
7. Verify Catalyst CLI target (outside restricted sandbox if `EPERM` occurs):
   ```powershell
   catalyst.cmd whoami
   catalyst.cmd project:list
   ```
   Confirm `Campusync-AI (active) (base)` `61518000000112001` in `IN`.

## Deploying to Development

Catalyst CLI 1.30.0 `catalyst.cmd deploy` deploys to **Development** only:

```powershell
# Deploy both Web Client Hosting (client/dist) and campusync_api
catalyst.cmd deploy --only client,functions
```

If dependencies in `functions/campusync_api/node_modules/` are already cleanly installed from `functions/campusync_api/package-lock.json`, verify `catalyst.cmd deploy --help` for `--ignore-scripts` behavior before using it.

Do **not** run `catalyst.cmd deploy` against any other project or environment.

## Post-deploy verification (Development)

Run the non-mutating live smoke script against the exact Development URL:

```powershell
node scripts/live.mjs https://campusync-ai-60081084498.development.catalystserverless.in
```

It checks:
- `GET /server/campusync_api/api/v1/health` → `200`, `environment: "Development"`, `writesEnabled: false`, `sdk: "connected"`, `storage: "tables present"`
- `GET /server/campusync_api/api/v1/state` → `401`
- `GET /server/campusync_api/api/v1/events` → `401`
- Landing page loads at `1360px` and `390px` with no demo CTA, no horizontal overflow, decoded `campus.webp`, no canvas at `390px`, working FAQ, zero page errors, and passing Axe `wcag2a`/`wcag2aa`
- Hosted Catalyst login screen loads cleanly at `/__catalyst/auth/login`

## Enabling cloud writes (currently BLOCKED)

Before changing `writesEnabled = false` in `functions/campusync_api/index.js` or setting `CAMPUSYNC_WRITES=verified`:

1. Verify `CampusRevisions.Revision` (`BigInt`, mandatory, unique) and `CampusParts.Payload` (`Text`, mandatory) in Catalyst Console.
2. Confirm direct browser-role table permissions are denied on both tables.
3. Run `scripts/probe.ps1` (emulator-only) against `CampusIntegrityProbe` and obtain vendor/empirical proof of atomic conditional insert uniqueness under concurrent writers.
4. Confirm retry/reconciliation behavior for uncertain commits and orphan `CampusParts` cleanup.
5. Set `CAMPUSYNC_OWNER_ID` (valid 5–30 digit Catalyst user ID) in Catalyst function environment variables.
6. Confirm an institutional retention/archive plan for snapshots exceeding the 20-part (~142 KB gzipped) pilot ceiling (or migrate to normalized tables).
7. Re-run concurrent write, retry, stale-version, and role-boundary verification against `Development`.

## Production release gates (NOT approved / NO env configured)

Production requires explicit approval and all of the following:
- Separate Production Catalyst environment created and configured (none exists today).
- Catalyst API Gateway enabled with aggregate rate limits and project restriction (`apig:status` is currently `DISABLED`).
- Tested CSP headers for Web Client Hosting and confirmed cookie/session revocation and expiry behavior.
- Backup, archival, redaction, deletion, and denied-action audit policies approved.
- Explicit contract, privacy, regional-processing, and budget approval for any paid services (Gemini, Mail, Cache, File Store, API Gateway).
- Complete post-fix unit, integration, E2E, accessibility, and live smoke evidence recorded in [docs/IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).
