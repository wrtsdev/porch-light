# Monthly operating cost estimate

Prices were checked on 2026-12-13 against vendor pages. Vendors change pricing; re-verify before committing. These are planning estimates, not quotes.

## Today (Stage 1, private staging) — incremental cost: **$0/month**
| Item | Cost | Note |
|---|---|---|
| Hostinger Unlimited Web Hosting | already paid ($203.88/yr ≈ $17/mo) | Empty plan; renews 2027-11-11 |
| MySQL, SSL, temporary subdomain | included | |
| GitHub private repo + Actions | $0 on free tier for this size | |
| Video (bundled demo + a few test uploads) | $0 | Served from hosting disk, private only |
| AI generation | $0 | Nothing generated; every spend needs founder approval |

## Video delivery is the cost driver
Assumptions: episodes ≈ 1 minute; a season of 40 episodes ≈ 40 minutes stored; 1080×1920 at ~3 Mbps ≈ 22 MB per delivered minute; viewers watch ~30 min/month.

Published rates used:
- **Cloudflare Stream**: storage is $5 per 1,000 minutes; delivery is $1 per 1,000 minutes, with bandwidth included and encoding free.
- **Bunny Stream**: encoding free; storage from $0.01/GB per region; delivery $0.005–$0.01/GB (EU/NA); $1/month minimum.
- **Mux**: 100k free delivery minutes per month, then from $0.0008/min at 720p (more for 1080p). Paid plans start at $20/mo.

| Stage | Active users | Minutes delivered / mo | Cloudflare Stream | Bunny Stream | Mux (720p) |
|---|---|---|---|---|---|
| 1 | 100 | 3,000 | ≈ $8 | ≈ $1 (minimum) | $0 (free tier) |
| 2 | 1,000 | 30,000 | ≈ $35 | ≈ $7 | $0 (free tier) |
| 3 | 10,000 | 300,000 | ≈ $305 | ≈ $66 | ≈ $160 |
| 4 | 100,000 | 3,000,000 | ≈ $3,000 | ≈ $660 | ≈ $2,300 |
| 5 | 1,000,000 | 30,000,000 | enterprise pricing | ≈ $6,600 | enterprise pricing |

Bunny is cheapest per GB, while Cloudflare/Mux offer simpler minute-based billing and stronger player/analytics tooling. Recommendation: pilot on **Bunny Stream or Cloudflare Stream**, behind the existing signed-URL interface, and decide at Stage 2 with real data.

## Other recurring costs to expect (not yet incurred)
| Item | When | Rough range |
|---|---|---|
| App hosting upgrade (Cloud/VPS) | Stage 2–3 | Hostinger Cloud or VPS tiers; verify in hPanel |
| Managed database + backups | Stage 3 | $15–$100/mo |
| Email service (transactional + marketing) | Launch | free tier to $20–$50/mo |
| Payment fees (Stripe / app stores) | Launch | per-transaction %; app stores take a commission on in-app digital purchases |
| Error monitoring / uptime | Launch | free tiers available |
| Apple Developer / Google Play | Native apps | $99/yr / $25 one-time |
| AI generation per episode | Production | Track in StudioOS → Economics. The illustrative seed entries total about $180 for Ep 1 and are **not** real spend. |
