# Product roadmap and prioritized backlog

## Roadmap
| Release | Goal | Scope |
|---|---|---|
| **Build 001** (this) | Working prototype + backend foundation | Consumer app, StudioOS, REST API, schema, tests, docs, private preview |
| **R1 — Private staging** | Founder and testers on Hostinger | Authorized deploy, MySQL verified, real admin account, Basic-auth gate, backups |
| **R2 — Pilot validation** | Publish Ep 1–3 + trailer (after rights clearance) | Video CDN, real footage import, pilot gate tracking, email list, social UTM campaigns |
| **R3 — Paid beta** | Real revenue in sandbox → live | Stripe web checkout + webhooks, email verification and password reset, ToS/Privacy, account deletion job |
| **R4 — Native apps** | iOS/Android | Expo/React Native on the same API, Apple IAP / Google Play Billing via RevenueCat, push notifications |
| **R5 — Scale** | Stage 3+ | Recommendations, CDN adaptive bitrate, analytics warehouse, multi-series slate |

## Prioritized backlog
P0 = before testers, P1 = before public pilot, P2 = before paid launch, P3 = later.

| # | P | Item |
|---|---|---|
| 1 | P0 | Founder authorizes and confirms the Unlimited plan supports Node.js; create isolated staging site + DB (docs/DEPLOYMENT.md) |
| 2 | P0 | Run migrations + full test suite against Hostinger MySQL |
| 3 | P0 | Create real admin via `SEED_ADMIN_*`; disable demo accounts |
| 4 | P0 | Founder review: Ep 1 wardrobe and cliffhanger, Ep 2–5 titles, pricing assumptions |
| 5 | P1 | Video CDN adapter (Bunny or Cloudflare Stream) with signed playback; direct-to-CDN uploads from StudioOS |
| 6 | P1 | Server-side ad-reward verification, or disable ad unlocks |
| 7 | P1 | Publication workflow guard: block `published` unless rights cleared + QA task approved |
| 8 | P1 | Scheduled publishing job (honor `publish_at`) |
| 9 | P1 | Email capture → ESP/CRM sync (Marblism adapter) with double opt-in |
| 10 | P1 | Thumbnails and cover-art upload replacing generated art |
| 11 | P1 | Scene/shot editor UI on top of existing `scenes`/`shots` tables |
| 12 | P2 | Stripe Checkout + webhook entitlements (idempotent), sandbox first |
| 13 | P2 | Email verification, password reset, admin MFA |
| 14 | P2 | Automated account deletion + data export endpoint |
| 15 | P2 | Legal pages, cookie consent, age gate |
| 16 | P2 | Error monitoring, uptime checks, log retention |
| 17 | P3 | AI provider adapters (OpenArt, Kling, Veo, Seedance, MiniMax, ElevenLabs), with spend caps and approval workflow |
| 18 | P3 | Recommendation service using viewing history |
| 19 | P3 | HLS adaptive bitrate + offline downloads in native apps |
| 20 | P3 | Multi-language captions and localization |

## Next-release recommendations
1. Approve staging (items 1–3), so testers can use the real backend.
2. Generate the single proof-of-style shot (needs your spend approval), then produce Ep 1. Attach it in StudioOS → Content.
3. Pick a video CDN at R2; the code change is one adapter behind `/playback`.
