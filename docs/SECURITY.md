# Security assessment — Build 001

Scope: source in this repository, reviewed against OWASP Top 10 (2021) and ASVS L1 basics. Automated evidence: `tests/api.test.ts`, `npm audit` (0 known vulnerabilities in production dependencies on 2026-12-13).

## Controls in place
| Area | Control |
|---|---|
| Authentication | bcrypt (cost 12); generic error on bad credentials; bcrypt always runs (limits user enumeration by timing); auth rate limit 20 / 15 min / IP |
| Sessions | 256-bit random token in `httpOnly`, `SameSite=Lax`, `Secure` (prod) cookie; only SHA-256 stored server-side; 30-day expiry; sign-out deletes the row |
| CSRF | All non-GET API calls require `X-Requested-With: porchlight`; Origin must match `PUBLIC_ORIGIN` in production |
| Authorization | Role checks server-side on every StudioOS route; entitlements recomputed server-side; prices and balances read from DB only |
| Input validation | zod schemas on every write; strict enums, length caps, regex ids, hex colours, HTTPS-only video URLs |
| Injection | knex parameterized queries only; React escapes output; SEO injection HTML-escapes values and escapes `<` in JSON-LD |
| Headers | helmet: CSP (`default-src 'self'`, no inline scripts, `frame-ancestors 'none'`), HSTS, nosniff, referrer policy; `x-powered-by` off |
| Rate limiting | 300 req/min/IP on the API |
| Media | Upload MIME allowlist + size cap + magic-byte check + SHA-256; random storage names; path-traversal guard; signed 1-hour URLs; captions entitlement-checked |
| Payments | Simulated only; transactional ledger; non-negative balances; idempotency keys prevent double charges |
| Privacy | Analytics opt-out enforced server-side; marketing email consent; data download; deletion request recorded and audited |
| Secrets | Environment variables only; `.env` git-ignored; production refuses to boot without a 32+ char `SESSION_SECRET` |
| Audit | Every StudioOS write logged with actor, action, target, IP |
| Staging | Optional Basic-auth gate for the whole site + `noindex` robots |

## Findings and residual risks (prioritized)
| # | Severity | Issue | Recommendation |
|---|---|---|---|
| S1 | High (before launch) | Ad-supported unlock trusts the client | Grant only after an ad-network server-to-server reward callback |
| S2 | High (before launch) | Video served from app disk, signed URL reusable for 1 h | Move to a video CDN with per-viewer signed playback tokens; shorten TTL |
| S3 | Medium | No email verification or password reset | Add verified email, reset flow with single-use tokens |
| S4 | Medium | In-memory rate limiter resets on restart / isn't shared across processes | Redis-backed store at Stage 3 |
| S5 | Medium | Account deletion is a request flag, not automated | Implement a deletion job (anonymize events, delete PII) with a 30-day SLA |
| S6 | Medium | No MFA for admin accounts | TOTP for admin/producer roles |
| S7 | Low | Demo accounts if `SEED_DEMO_ACCOUNTS=true` in prod | Keep `false` outside dev (default in production) |
| S8 | Low | Uploaded files not malware-scanned | Magic bytes already block disguised files; add ClamAV or CDN ingest scanning |
| S9 | Info | MySQL path verified by code review, not executed in this environment | Run `npm run migrate` + the test suite against staging MySQL before launch |

## Compliance readiness (not legal advice)
Still needed before launch: Terms of Service, Privacy Policy, cookie/consent notice, age gating and content ratings per store requirements, app-store purchase rules (digital content must use IAP inside iOS/Android apps), DMCA/takedown process, and records of AI-generation provenance and commercial rights for every published asset (tracked in `asset_rights`).
