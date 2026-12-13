# Porch Light Studios — Build 001

Mobile-first microdrama streaming platform (**Porch Light**) plus the internal production system (**StudioOS**). The flagship series is *Chasing the Light*.

> Status: functional prototype. Payments are **simulated**. No production footage exists; Episodes 1–5 use a generated **demonstration clip**. Nothing is deployed publicly.

## What's in the box

| Area | What works |
|---|---|
| Consumer app | Home (featured, continue watching, season row, genres, promo banner, recommendation placeholder) · Discover (search by series, character, genre, episode; genre filters; featured collection) · Series page (synopsis, rating, episode list with free/premium/in-development markers, trailer, resume, My List, share, cast, email capture, season unlock) · 9:16 vertical player (swipe/arrow-key episode change, autoplay-next countdown, captions, seek, mute, fullscreen, episode grid, like/save, premium lock and paywall) · Profile (account, subscription, credits, promo codes, referral code, My List, viewing and purchase history, notifications, privacy controls, data download, deletion request) |
| StudioOS | Executive dashboard (labeled sample KPIs plus live event metrics and the Starter Kit pilot gate) · Pipeline kanban (Concept → … → Published) · Content manager (series/episodes CRUD, video and WebVTT import, access, pricing, scheduling, feature/archive) · Digital casting with rights/provenance · Prompt library with Ep 1 shot list and series bible · Production economics · Marketing (funnel, UTM links, campaigns, promo codes) · Settings (monetization engine, audit log) |
| Backend | Express REST API, MySQL/MariaDB schema plus migrations (SQLite for dev/tests), bcrypt and httpOnly session cookies, role-based access, server-side entitlement checks, signed short-lived media URLs, credit ledger with idempotent purchases, analytics events, audit log, SEO/JSON-LD server rendering, sitemap/robots |
| Quality | 33 automated tests (API, entitlements, demo-mode acceptance flows), TypeScript strict, CI workflow, `npm audit` clean |

## Quick start

```bash
npm install
npm test                 # 33 tests
npm run dev              # web app on :5173 (talks to the API through a proxy)
npm run dev:api          # API on :3000 with SQLite in ./data (no MySQL needed)
```

Demo accounts (local/dev only; `SEED_DEMO_ACCOUNTS=true`): `viewer@demo.porchlight` and `founder@demo.porchlight`. The password for both is `demo1234`.

Browser-only demo mode (no server): `VITE_API_MODE=local npm run dev`.

> `better-sqlite3` (local SQLite only) is an optional dependency, so a production install never needs a native build. If it fails to install on your machine, the API tests can't run: reinstall with network access to nodejs.org, or set `npm_config_nodedir` to your local Node install.

## Build and run in production

```bash
npm run build            # dist/ (web) + dist-server/ (API)
npm run migrate          # applies migrations + idempotent seed
npm start                # node dist-server/server/index.js
```

`npm run build:preview` makes the single-file interactive preview (`dist-preview/index.html`, demo mode).

Configuration is environment-only; see `.env.example`. Deployment steps for Hostinger are in `docs/DEPLOYMENT.md`.

## Layout

```
shared/     domain types, monetization/entitlement logic, metrics, seed catalog (used by web + API)
src/        React 19 + TypeScript + Tailwind 4 web app (PWA)
  lib/      api interface, LocalApi (demo mode), HttpApi (REST), analytics/UTM, media store
  pages/    consumer screens + studio/ (StudioOS)
server/     Express API: config, db + migrations, auth, routes, schemas (zod), providers (stubs)
tests/      vitest suites
docs/       architecture, data model, Hostinger assessment, security, costs, roadmap, decisions, test results
docs/starter-kit/  the founder's Starter Kit v0.1 (canonical production packet)
```

## Documentation

- `CLAUDE.md`: engineering standards and project memory for future sessions
- `docs/HOSTINGER_ASSESSMENT.md`: read-only infrastructure findings and recommendation
- `docs/DEPLOYMENT.md`: staging deployment runbook (requires founder authorization)
- `docs/ARCHITECTURE.md`: system design and scalability stages
- `docs/DATA_MODEL.md`: tables, relationships, indexes
- `docs/SECURITY.md`: security assessment
- `docs/COST_ESTIMATE.md`: monthly operating cost estimate
- `docs/ROADMAP_BACKLOG.md`: roadmap and prioritized backlog
- `docs/DECISION_LOG.md`: founder decision log
- `docs/TEST_RESULTS.md`: test and verification evidence
