# Deployment runbook — private staging on Hostinger

> **Executed 2026-12-13 with founder authorization.** Private staging is live at https://caring-palevioletred-wolf-39.hostingersite.com (Unlimited Web Hosting plan, account u204081989, Boston datacenter, database `u204081989_porchlight`, auto-deploy from `wrtsdev/porch-light` branch `main`). No existing site, domain, DNS record, database or mailbox was touched.

## Hostinger lessons (keep these true)
- The Node runner (LiteSpeed `lsnode`) loads the entry with `require()`: **no top-level `await`** in `server/index.ts`.
- It expects `listen()` within **3 seconds**: the server listens first and answers 503 until migrations and seeding finish.
- With `NODE_ENV=production`, `npm install` skips devDependencies, so **build tools live in `dependencies`**.
- `hosting_databases_setup-website` writes `DB_HOST=localhost`; the app maps it to `127.0.0.1`.
- Its DB password is never returned, so **never use the API's full env-var replace afterwards**. It would wipe `DB_PASSWORD`. Edit single variables in hPanel instead.
- A Git build started right at push time can fail at "clone"; start it again with `hosting_nodejs_start-build`.

## Prerequisites
- Founder approval of F-001, F-002 and F-010 in `DECISION_LOG.md`.
- Confirm in hPanel that the chosen plan lists Node.js apps (Business plan: confirmed; Unlimited plan: confirm).

## Steps
1. **Website:** create a new Node.js website on a temporary `*.hostingersite.com` subdomain on the approved plan. Poll `hosting_websites_list-setups` until `completed`.
2. **Database:** create a MySQL database and user dedicated to Porch Light (for example `uXXXX_porchlight`). Do not reuse the EventOS/ECS databases.
3. **Environment variables:** set them in hPanel → Node.js (or via `hosting_nodejs_replace-environment-variables`, which is a full replace):
   `NODE_ENV=production`, `PUBLIC_ORIGIN=https://<subdomain>`, `DB_HOST=127.0.0.1`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `SESSION_SECRET` (48+ random chars), `STAGING_BASIC_AUTH=<user>:<long-password>`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_ACCOUNTS=false`, `UPLOAD_DIR=<path outside public_html>`.
4. **Deploy:** either
   - GitHub: push this repo to a private GitHub repo, connect GitHub in hPanel once, then deploy branch `main` with app type `express`, Node 22, build script `build`, entry `dist-server/server/index.js`; or
   - CLI: `hostinger up . --domain <subdomain> --format json`.
   The build installs dev dependencies (Vite, TypeScript), then runs `npm run build`.
5. **Migrate:** the server applies migrations and the idempotent seed on boot (`server/index.ts`). Confirm the log line `migrations applied: 001_init`.
6. **Verify:** `GET /api/health` → `{"ok":true}`; browser prompts for staging credentials; sign in as admin; attach a test video; play Ep 1; check SSL padlock.
7. **Remove** `SEED_ADMIN_PASSWORD` from the environment after the first successful boot.

## Rollback
Redeploy the previous Git commit (auto-deploy) or re-run `hostinger up` from the previous build. Migrations are additive; restore the DB from Hostinger backup if a migration must be undone.

## Going public (later, separate approval)
Remove `STAGING_BASIC_AUTH`, attach a custom domain (`connect-domain` flow, no changes to existing records), move video to a CDN, and complete the P1/P2 backlog security items.

## Video service: Bunny Stream

1. Create a bunny.net account, then **Stream → Add video library** (e.g. "porch-light-staging"). Pick replication regions near your viewers.
2. In the library's **API** tab, copy the **Video library ID**, the **API key** and the **CDN hostname** (`vz-….b-cdn.net`).
3. Optional (recommended before public launch): turn on **Security → CDN token authentication**, and copy the **token authentication key**.
4. In StudioOS → Settings → Video service, paste the values, **Save**, then **Test connection**.
5. StudioOS → Content → **Attach video** now uploads straight to Bunny and shows encoding progress. Viewers stream adaptive HLS; Safari plays it natively and other browsers load hls.js.

Uploads that went to the app server before Bunny was set up keep playing from the server. Re-attach them to move them to Bunny.
