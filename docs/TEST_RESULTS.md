# Test results — Build 001

Run on 2026-12-13 in the build workspace (Node 22, Linux, headless Chromium).

## Summary

| Check | Result |
|---|---|
| TypeScript strict (web + server) | ✅ 0 errors |
| Automated tests (vitest) | ✅ 33 / 33 passed |
| Production build (`npm run build`) | ✅ web 402 KB JS (118 KB gzip), server compiled |
| Single-file preview build | ✅ 538 KB (188 KB gzip) incl. demo video |
| `npm audit --omit=dev` | ✅ 0 vulnerabilities |
| Clean install from the delivered zip (`npm ci && npm run build`) | ✅ exit 0, build succeeds |
| Production server smoke test (SQLite) | ✅ /api/health ok, SEO title injected, SPA routes 200 |
| Browser E2E (Chromium, 390×844 + 1280×860) | ✅ home → series → sign-in → play Ep 1 → locked Ep 4 → paywall → unlock with credits → StudioOS screens; 0 console/page errors |
| Preview (demo mode, file://) | ✅ admin sign-in, Ep 1 video playing (currentTime 2.48 s), 0 errors |
| Accessibility (axe-core 4, WCAG 2.0/2.1/2.2 A+AA rules) | ✅ 0 violations on 8 screens after fixing a contrast issue on placeholder rows |
| CSP enforcement | ✅ inline script injection blocked by `script-src 'self'` (observed during the axe run) |

## Acceptance criteria (directive §18)

| # | Criterion | Evidence |
|---|---|---|
| 1 | Browse series | api: lists Chasing the Light with 40 episodes; local: browse catalog; E2E |
| 2 | Play imported demo video | api: signed media URL with HTTP 206 range; E2E + preview playback |
| 3 | Save and resume progress | api + local progress tests; player resumes at saved position |
| 4 | Watchlist | api + local watchlist tests |
| 5 | Simulate premium access | entitlement unit tests; api unlock/subscription/idempotency tests; E2E paywall |
| 6 | Admin creates and manages a series | api: admin creates/archives series; slug conflict 409 |
| 7 | Admin associates footage | api: validated upload then playable; fake/invalid files 415 |
| 8 | Admin manages characters and tasks | api + local tests |
| 9 | Dashboard shows labeled sample metrics | Dashboard screen: SAMPLE DATA banner, every tile labeled sample |
| 10 | Mobile and desktop sizes | E2E at 390×844 and 1280×860 |
| 11 | Build and automated tests pass | this report |
| 12 | Deployable on verified Hostinger environment | **Pending founder authorization.** Business plan Node.js support verified; Unlimited plan needs hPanel confirmation. MySQL path not executed here (no MySQL server in this workspace) |

## Not yet tested

- Against a real MySQL/MariaDB server (run `npm run migrate && npm test` with `DB_CLIENT=mysql` on staging).
- Physical iOS/Android devices and Safari (Chromium only here).
- Load/performance testing beyond local smoke tests.

## Test log

```
 ✓ tests/api.test.ts > catalog + playback entitlements > health check 16ms
 ✓ tests/api.test.ts > catalog + playback entitlements > lists Chasing the Light with 40 episodes and hides media details from the public 6ms
 ✓ tests/api.test.ts > catalog + playback entitlements > serves free episode 1 via a signed media URL, with range support 9ms
 ✓ tests/api.test.ts > catalog + playback entitlements > locks premium episode 4 and refuses placeholder episode 6 3ms
 ✓ tests/api.test.ts > accounts, credits and simulated purchases > rejects state changes without the CSRF header 6ms
 ✓ tests/api.test.ts > accounts, credits and simulated purchases > rejects bad credentials and invalid sign-ups 252ms
 ✓ tests/api.test.ts > accounts, credits and simulated purchases > signs up, unlocks an episode with credits (server price), and is idempotent 263ms
 ✓ tests/api.test.ts > accounts, credits and simulated purchases > refuses unlocks when credits are insufficient (402) and refuses placeholders 257ms
 ✓ tests/api.test.ts > accounts, credits and simulated purchases > subscription unlocks all produced premium episodes; cancel removes access 257ms
 ✓ tests/api.test.ts > accounts, credits and simulated purchases > promo codes apply once 257ms
 ✓ tests/api.test.ts > accounts, credits and simulated purchases > referral codes reward both accounts 499ms
 ✓ tests/api.test.ts > viewer state > saves and resumes progress; maintains watchlist and likes 266ms
 ✓ tests/api.test.ts > viewer state > requires sign-in for personal writes 1ms
 ✓ tests/api.test.ts > viewer state > stores analytics events and honours analytics opt-out 256ms
 ✓ tests/api.test.ts > StudioOS role-based access > blocks viewers and anonymous users 264ms
 ✓ tests/api.test.ts > StudioOS role-based access > admin creates and manages a series and episode, with audit log 272ms
 ✓ tests/api.test.ts > StudioOS role-based access > associates video footage with an episode (validated upload) and plays it 266ms
 ✓ tests/api.test.ts > StudioOS role-based access > manages characters (with rights) and production tasks; only admins delete 276ms
 ✓ tests/api.test.ts > StudioOS role-based access > admin-only pricing config 257ms
 ✓ tests/api.test.ts > web delivery > injects SEO metadata + JSON-LD on series pages and sets security headers 3ms
 ✓ tests/localApi.test.ts > demo-mode acceptance flows > 1. browse series and the 40-episode catalog 7ms
 ✓ tests/localApi.test.ts > demo-mode acceptance flows > 2–3. plays demo video; progress saves and resumes 6ms
 ✓ tests/localApi.test.ts > demo-mode acceptance flows > 4. maintains a watchlist 2ms
 ✓ tests/localApi.test.ts > demo-mode acceptance flows > 5. simulates premium access: locked → credits unlock → playable 4ms
 ✓ tests/localApi.test.ts > demo-mode acceptance flows > 6–8. admin manages series, attaches video, characters and tasks; viewers are refused 6ms
 ✓ tests/localApi.test.ts > demo-mode acceptance flows > honours analytics opt-out 11ms
 ✓ tests/monetization.test.ts > decideAccess (shared entitlement logic) > first three episodes are free, even anonymously 2ms
 ✓ tests/monetization.test.ts > decideAccess (shared entitlement logic) > episode 4 is locked for anonymous and free users with its price 0ms
 ✓ tests/monetization.test.ts > decideAccess (shared entitlement logic) > placeholders are never playable, even for subscribers 0ms
 ✓ tests/monetization.test.ts > decideAccess (shared entitlement logic) > active subscription unlocks premium; canceled does not 0ms
 ✓ tests/monetization.test.ts > decideAccess (shared entitlement logic) > episode and season entitlements unlock 0ms
 ✓ tests/monetization.test.ts > decideAccess (shared entitlement logic) > free-episode count is configurable 0ms
 ✓ tests/monetization.test.ts > decideAccess (shared entitlement logic) > annual plan savings computed from config 0ms
 Test Files  3 passed (3)
      Tests  33 passed (33)
```
