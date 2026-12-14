# CLAUDE.md — Porch Light Studios engineering memory

Read this first in every development session.

## Product
- Company: Porch Light Studios. Founder: Robert Rivers. Consumer app: **Porch Light**. Internal system: **StudioOS** (working name).
- Positioning: "Original stories. Powerful moments. Extraordinary entertainment."
- Flagship: *Chasing the Light*, a supernatural survival thriller. Season 1 target is 40 vertical episodes of 45–90 s.
- Competitive references for UX only: ReelShort, DramaBox, ReelyGo, ShortMax. Never copy their content, branding, code or distinctive assets.

## Canon and content rules (source: docs/starter-kit/PRODUCTION.md)
- Canon characters: **Mara Kline** (former 911 dispatcher), **Dottie** (bodega owner, Boston accent, bat), **Eli** (nervous young scavenger, backpack), **June** (Black scientist, braids, brass lantern, introduced after Ep 1).
- Ep 1 "The Last Normal Night" (65 s) has an approved script and shot list. Its wardrobe and cliffhanger specifics are marked **for review**.
- Ep 2–5 titles are **provisional**. Ep 6–40 have no titles ("Episode 06" …). Do not invent story or titles; mark anything new `provisional: true`.
- Threat rule: darkness is an absence (rain/reflections vanish). Never a visible creature, never gore.
- Content states: `published` (real footage, cleared), `demo` (demonstration clip, labeled on screen), `placeholder` (not produced, never playable). **Never present demo or placeholder as finished footage.**
- Pricing is test assumptions: 3 free episodes, 20-credit unlocks, $7.99/mo, $69.99/yr, 100 starting test credits.

## Architecture (see docs/ARCHITECTURE.md)
- `shared/` is framework-free TypeScript used by web and API. `decideAccess()` is the single entitlement rule; the API re-checks it server-side before issuing a media URL.
- Web: Vite + React 19 + TS + Tailwind 4, PWA. `PorchLightApi` interface with two implementations: `LocalApi` (browser-only demo/preview) and `HttpApi` (REST).
- API: Express 5 + knex. MySQL/MariaDB in production (Hostinger, host **127.0.0.1**), SQLite for dev/tests. Migrations are imported explicitly in `server/db.ts`.
- Video: **Bunny Stream** (`server/videoService.ts`). StudioOS uploads go browser → Bunny over TUS with server-signed, short-lived credentials; playback gets a 1-hour HS256 directory-token HLS URL only after `decideAccess`; hls.js loads on demand (Safari plays natively). Without Bunny settings, the fallback is local disk via signed `/api/media/:token` URLs (testing only).
- AI providers, payments and CRM live behind interfaces in `server/providers.ts`. All are stubs. Do not claim an integration works until it's implemented and tested.

## Deployment (staging)
- Live: https://caring-palevioletred-wolf-39.hostingersite.com (HTTP Basic gate). Hostinger Unlimited plan, account u204081989. Pushes to `wrtsdev/porch-light` main auto-deploy.
- Read docs/DEPLOYMENT.md "Hostinger lessons" before touching startup, dependencies or env vars.

## Engineering standards
- TypeScript strict on both sides. `npm run typecheck && npm test && npm run build` must pass before any handoff.
- Validate every API input with zod (`server/schemas.ts`). Never trust client prices, balances or ids for authorization.
- State-changing requests require the `X-Requested-With: porchlight` header (CSRF). Sessions are httpOnly, SameSite=Lax cookies; only the token hash is stored.
- Money and credit changes go through `applyCredits()`: transactional, non-negative balance, ledger row, optional Idempotency-Key.
- Every StudioOS write calls `audit()`.
- Secrets only in environment variables or server-side `app_config` (D-008: Bunny keys, entered by admins in StudioOS). Never in code, the client bundle, API responses, git, or docs.
- Accessibility: WCAG 2.2 AA target, with keyboard paths, visible focus, labeled controls, captions on, and reduced-motion respected.
- Keep sample data visibly labeled ("SAMPLE" / "ILLUSTRATIVE").

## Operating constraints (from the Build 001 directive)
- Do not modify existing Hostinger sites, domains, DNS, databases or email for the founder's other businesses (WRTS, EventOS, CapitalOS, ECS, robertsrivers.com, lazylobsterfestival.com…).
- Get explicit founder approval before spending money, creating or altering Hostinger resources, claiming domains, activating live payments, spending AI generation credits, or publishing publicly.
- Never claim deployment or integration success without evidence (URLs, logs, test output).

## Project decisions (see docs/DECISION_LOG.md for the full log)
- D-001: Vite SPA + Express instead of Next.js, so the app runs as one Node.js process on Hostinger shared/cloud hosting and keeps clean SEO via server-injected meta.
- D-002: MySQL (Hostinger-included) over Supabase/Postgres for Build 001, at $0 incremental cost. The schema is portable via knex.
- D-003: Starter Kit v0.1 is canonical. The invented demo slate was removed; only *Chasing the Light* is listed.
- D-008: Bunny Stream keys may live in `app_config` (admin-entered, never returned) because Hostinger's API env replace would wipe the platform-generated DB password. `BUNNY_*` env vars override when set.
- D-004: Kit analytics event names: episode_start, episode_complete, next_episode_start, paywall_view, purchase_completed, subscription_cancelled (+ paid_intent_click, email_capture).
