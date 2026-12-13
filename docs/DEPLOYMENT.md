# Deployment runbook — private staging on Hostinger

> **Not executed.** Every step that creates or changes Hostinger resources needs founder authorization (Build 001 directive §4). Nothing here touches existing sites, domains, DNS, databases or email.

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
