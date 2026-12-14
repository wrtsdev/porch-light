# Founder decision log

## Decisions made autonomously (reversible)
| ID | Date | Decision | Rationale | Reversal cost |
|---|---|---|---|---|
| D-001 | 2026-12-13 | Vite + React SPA served by Express instead of Next.js | One Node process on Hostinger; no edge/serverless dependency; SEO via server-injected meta | Medium: UI components port directly to Next.js |
| D-002 | 2026-12-13 | MySQL (Hostinger-included) instead of Supabase/Postgres (kit suggestion) | $0 incremental; already available | Low–medium: knex schema ports to Postgres |
| D-003 | 2026-12-13 | Starter Kit v0.1 is canonical; removed invented concept series | Kit: "additional series after pilot is validated" | Low |
| D-004 | 2026-12-13 | Adopted kit analytics names + unlock price 20 credits + 100 starting test credits | Consistency with kit | Low |
| D-005 | 2026-12-13 | Generated a 10 s procedural "DEMONSTRATION FOOTAGE" clip for Ep 1–5 | Allows testing playback/progress/paywall without claiming produced footage | None: replace via StudioOS |
| D-006 | 2026-12-13 | Hash routing in the single-file preview; clean URLs in production | Artifact sandbox constraint | None |
| D-008 | 2026-12-13 | Bunny Stream as the video service; keys stored server-side in `app_config` via StudioOS (env vars override) | Cheapest per GB; admins can set it from a phone; Hostinger env replace would wipe DB_PASSWORD | Low: adapter swap |
| D-007 | 2026-12-13 | Video served from app disk via signed URLs for Stage 1 only | Zero cost; CDN required before public pilot | Low: adapter swap |

## Decisions needed from you
| ID | Question | Options / recommendation | Blocks |
|---|---|---|---|
| F-001 ✅ approved 2026-12-13, live | Authorize staging on Hostinger? | **Recommended:** Unlimited Web Hosting plan (empty, already paid) if hPanel shows Node.js support; else a new isolated site + DB on the Business plan | R1 |
| F-002 ✅ temporary subdomain caring-palevioletred-wolf-39.hostingersite.com | Staging URL | Free `*.hostingersite.com` temporary subdomain (no DNS change), or claim a free domain (registration) | R1 |
| F-003 | Approve Ep 1 adaptation choices | Mara wardrobe, Dottie wardrobe, cliffhanger line "Not this one too." (marked for review) | Ep 1 generation |
| F-004 | Approve or replace Ep 2–5 titles | Get Inside / The First Rule / The Voice Outside / Power Failure | Catalog |
| F-005 | Pricing assumptions | 3 free eps, 20 cr/episode, 400 cr/season, $7.99/mo, $69.99/yr, credit packs $1.99/$4.99/$9.99 | R3 |
| F-006 | Authorize the proof-of-style generation (one shot) | Choose provider; set a credit cap | Production |
| F-007 ✅ Bunny Stream (2026-12-13) | Video CDN choice | Bunny Stream (lowest $/GB) vs Cloudflare Stream (simple per-minute) vs Mux (free 100k min, strong tooling) | R2 |
| F-008 | Ad-supported unlocks | Keep (requires ad network + server callback) or disable for launch | R2 |
| F-009 | Payment provider for web | Stripe (recommended) and RevenueCat for native | R3 |
| F-010 ✅ wrtsdev/porch-light (private), Hostinger auto-deploy on main | GitHub repository | Create a private repo (e.g. `porch-light-studios/porchlight`) and connect it to Hostinger auto-deploy | R1 |
