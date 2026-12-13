# Architecture

## Overview

```
 Browser / PWA (React 19, Tailwind 4)          future: iOS / Android (React Native / Expo)
   │  PorchLightApi interface                     │  same REST API + shared/ types
   ├─ LocalApi  (demo mode: localStorage + IndexedDB, used by the preview)
   └─ HttpApi   (REST, httpOnly session cookie, CSRF header, idempotency keys)
                    │
          Express 5 API (single Node.js process on Hostinger)
          ├─ helmet CSP · rate limits · staging Basic-auth gate
          ├─ auth (bcrypt, hashed session tokens) · RBAC (viewer/admin/producer/analyst)
          ├─ catalog · viewer state · commerce (simulated) · analytics · StudioOS CRUD · audit
          ├─ entitlement check (shared/decideAccess) → HMAC-signed 1-hour media URL
          ├─ SEO: server-injected <title>/OG/canonical + schema.org TVSeries JSON-LD, sitemap, robots
          └─ static SPA (dist/) with history fallback
                    │ knex
          MySQL / MariaDB (Hostinger, 127.0.0.1)  ·  SQLite (dev/tests)
                    │
          Media: local disk (Stage 1 only) → video CDN with signed playback (Stage 2+)
```

## Why this stack (D-001, D-002)
- Hostinger web hosting runs Node.js apps as a single process with MySQL on the same server. A Vite SPA served by Express is one deployable unit with no serverless/edge dependencies, and it keeps server-rendered SEO for series pages.
- The kit's suggested Next.js + Supabase + Mux remains a valid path: `shared/` and the REST contract are framework-neutral, and knex migrations port to Postgres with minor type changes.
- Native apps reuse the same API, `shared/types.ts` and `decideAccess()`. No backend rebuild is needed.

## Key flows
- **Playback:** client → `GET /api/episodes/:id/playback` → server loads episode and profile, runs `decideAccess`, returns a signed `/api/media/<token>` URL plus captions URL. Placeholders are never playable. Captions are also entitlement-checked.
- **Unlock:** `POST /api/commerce/unlock-episode` with `Idempotency-Key` → `applyCredits()` in one DB transaction: row lock (MySQL), non-negative check, `transactions` + `credit_ledger` + `credit_balances` update, entitlement grant. The price is read from the DB.
- **Upload:** `POST /api/studio/episodes/:id/video` streams the raw body to disk, enforcing a MIME allowlist, size cap and magic bytes, recording a SHA-256, then creates `media_assets` and links the episode, with an audit entry.
- **Analytics:** client batches events every 2 s → `POST /api/events` (zod-validated; dropped if the user opted out). UTM/referral params are captured on landing and attached to every event.

## Scalability stages (planning targets, not guarantees)
| Stage | Users | App | Database | Video | Notes |
|---|---|---|---|---|---|
| 1 | 100 testers | Hostinger web hosting, 1 process | Hostinger MySQL | Local disk OK, private | Current target |
| 2 | 1,000 active | same, or Hostinger Cloud | same | **Video CDN required** (Cloudflare Stream / Bunny Stream / Mux), signed playback | Move uploads to direct-to-CDN |
| 3 | 10,000 | VPS / Cloud with 2+ processes behind proxy | Managed MySQL/Postgres, backups, read replica optional | CDN, adaptive bitrate (HLS) | Add Redis for sessions + rate limits; job queue for webhooks |
| 4 | 100,000 | Containers (2–4 instances), autoscaling | Managed DB with PITR | CDN, multi-region | Event pipeline to warehouse (BigQuery/ClickHouse) |
| 5 | 1M | Multi-region containers / edge | Sharded/replicated managed DB | Enterprise CDN contract, DRM | Dedicated recommendations service |

Rules that hold at every stage: video never flows through the app server in production; the API stays stateless except the DB; entitlements are always server-side.

## Monetization engine
`MonetizationConfig` (stored in `app_config`) drives free-episode count, prices, credit packs, referral reward and ad unlocks. Provider adapters (Stripe, Apple IAP, Google Play Billing, RevenueCat) are interfaces in `server/providers.ts`. Each future adapter must verify webhooks server-to-server and grant entitlements idempotently. Ad unlocks currently trust the client. Production requires an ad-network server callback.
