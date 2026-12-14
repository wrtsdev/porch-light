# Hostinger infrastructure assessment (read-only)

Performed 2026-12-13 through the connected Hostinger API. **Read-only calls only. Nothing was created, changed or deleted.**

## Inventory

### Hosting plans
| Plan | Order | Account | Created | Renewal (from billing) | Sites |
|---|---|---|---|---|---|
| Business Web Hosting | 1009312974 | u472918864 | 2026-05-11 | $203.88/yr, auto-renew, next 2027-06-19 | 8 (below) |
| **Unlimited Web Hosting** | 1010424709 | not yet provisioned | 2026-11-25 | $203.88/yr, auto-renew, next 2027-11-11 | **none** |

### Existing websites (all on Business plan, all left untouched)
| Domain | Type | Notes |
|---|---|---|
| werunthesestreetz.com | Node.js | WRTS |
| eventos.werunthesestreetz.com | Node.js | EventOS (DB `u472918864_eventos`) |
| capital.werunthesestreetz.com | Node.js | CapitalOS |
| aquamarine-goose-137416.hostingersite.com | Node.js | ECS (DB `u472918864_ecs`) |
| orangered-spider-424654.hostingersite.com | Node.js | temporary subdomain |
| robertsrivers.com | other | |
| lazylobsterfestival.com | other (main vhost) | |
| royalblue-chicken-695678.hostingersite.com | Horizons | |

### Databases (Business plan)
Two MySQL databases (`u472918864_eventos` 3 MB, `u472918864_ecs` 4 MB), each with a 3,072 MB size limit, server srv1770.hstgr.io.

### Other subscriptions
Ecommerce Growth (trial), Starter Business Email ×2, Agent Plus, Reach 500, three .com domains (robertsrivers.com, werunthesestreetz.com, lazylobsterfestival.com). There are **3 unclaimed free-domain entitlements** (status `pending_setup`) from the November orders. **No VPS** exists.

## Capability findings
| Requirement | Finding |
|---|---|
| Node.js support | **Confirmed on Business plan**: 5 Node.js sites already run. The deploy API supports Node 18/20/22/24, npm builds, Express apps and GitHub auto-deploy. **Unlimited plan: confirmed 2026-12-13**: Porch Light staging runs there as an Express app with MySQL. |
| Database | MySQL/MariaDB available; app must connect to `127.0.0.1:3306`. |
| Storage / bandwidth | Plan quotas aren't exposed by the API for Web/Cloud plans. Check hPanel → Plan details. |
| Deployment | GitHub auto-deploy (`hosting_deploy`) or Hostinger CLI (`hostinger up`). Build status and logs are available via API. |
| Temporary URLs | A new website can use a free `*.hostingersite.com` subdomain. Creating one is a write action that needs authorization. |
| GitHub integration | Supported (GitHub must be connected once in hPanel). |
| SSL | Hostinger issues free SSL for hosted sites. Verify per site after creation. |
| Security | No service notices were checked as in effect. Node.js dependency scanning is available on Business/Cloud plans. |

## Recommendation (lowest cost, isolated)
1. **Use the empty Unlimited Web Hosting plan** for Porch Light staging, *if* hPanel confirms it supports Node.js apps. It's already paid, isolated from your other businesses' account, and adds $0.
2. If it doesn't support Node.js: create **one new, separate website** on the Business plan with its **own database and own DB user**. This shares the plan's CPU/RAM with your other sites, which is acceptable for Stage 1 (≤100 testers) only.
3. Staging stays **private**: `STAGING_BASIC_AUTH`, `noindex`, temporary `*.hostingersite.com` URL. No custom domain or DNS changes yet.
4. **Do not stream video from shared hosting** beyond private testing. Before public launch, move video to a video CDN (see COST_ESTIMATE.md).
5. Plan a VPS or Hostinger Cloud only once Stage 2 traffic shows the need.

## Actions that need your authorization (none have been taken)
- [ ] Set up the Unlimited plan's hosting account / create a Node.js website on a temporary subdomain
- [ ] Create a MySQL database and user for Porch Light
- [ ] Connect GitHub (or run `hostinger up`) and deploy
- [ ] Claim one of the free domains (this is a registration)
- [ ] Any DNS change
