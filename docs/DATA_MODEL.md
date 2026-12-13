# Data model

Defined in `server/migrations/001_init.ts` (MySQL/MariaDB and SQLite compatible). Timestamps are ISO-8601 UTC strings; JSON payloads are TEXT columns parsed in `server/model.ts`.

| Table | Purpose | Key columns / relationships | Indexes |
|---|---|---|---|
| users | Accounts | email (unique), password_hash (bcrypt 12), referral_code (unique), referred_by, notification_prefs, privacy, deletion_requested_at | email, referral_code |
| roles | Role catalog | viewer, admin, producer, analyst | PK |
| user_roles | RBAC join | user_id → users, role_id → roles | PK(user_id, role_id) |
| sessions | Login sessions | token_hash (SHA-256 of cookie), user_id, expires_at | PK, user_id |
| series | Shows | slug (unique), status, featured, archived, art, season_price_credits, provisional | slug, (archived, featured) |
| seasons | Seasons | series_id → series | unique(series_id, number) |
| episodes | Episodes | series_id, season_id, number, status, stage, access, price_credits, video_asset_id → media_assets, video_url, captions_vtt, publish_at | (series_id, season, number), status |
| scenes | Scene breakdown | episode_id → episodes | episode_id |
| shots | Shot list | scene_id → scenes, time_range, framing, action, audio, prompt_id | scene_id |
| characters | Digital casting | series_id, wardrobe, voice_profile, continuity, generation_prompt, reference_image_asset_ids | series_id |
| media_assets | Video/image/caption files | kind, mime, bytes, storage, storage_key, sha256, uploaded_by | PK |
| asset_rights | Rights and provenance | subject_type + subject_id (character/media/episode), source, license, commercial_use_cleared, likeness_consent | unique(subject_type, subject_id) |
| production_tasks | Pipeline tasks | series_id, episode_id, stage, assignee, due_date | (series_id, stage) |
| generation_prompts | Prompt library | kind, provider, body, tags | PK |
| production_expenses | Economics | series_id, episode_id, category, amount_usd, credits, hours, sample | series_id |
| subscriptions | Plans | user_id, plan, status, provider (simulated/stripe/apple/google/revenuecat), renews_at | (user_id, status) |
| transactions | Purchase history | user_id, kind, amount_usd, credits, simulated, idempotency_key (unique) | (user_id, created_at) |
| credit_ledger | Immutable credit deltas | user_id, delta, reason, transaction_id | user_id |
| credit_balances | Balance cache | user_id (PK), balance (kept in the same transaction as the ledger) | PK |
| entitlements | Unlocks | user_id, kind (episode/series), target_id, source | unique(user_id, kind, target_id) |
| viewing_history | Progress / resume | PK(user_id, episode_id), position_sec, completed | PK |
| watchlists | My List | PK(user_id, series_id) | PK |
| likes | Likes | PK(user_id, episode_id) | PK |
| marketing_campaigns | Campaigns + UTM | utm_source/medium/campaign, landing_series_id, budget | PK |
| promo_codes / promo_redemptions | Promotions | code; one redemption per user | PK |
| email_captures | Lead capture | email, series_id, consent, utm | email |
| analytics_events | Event tracking | name, props, session_id, user_id, utm, at | (name, at), session_id |
| audit_logs | Admin audit trail | actor, action, target, ip, at | at |
| app_config | Monetization config | key → JSON value | PK |

## Access control summary
- Public: series (non-archived), episodes (media fields masked), public character bios, playback decision.
- Signed-in viewer: own progress, watchlist, likes, transactions, purchases, profile, privacy.
- producer: create/edit series, episodes, uploads, characters, tasks, prompts, expenses, campaigns, promos.
- admin: everything producers can do plus deletes, monetization config and audit log.
- analyst: read StudioOS lists, events and audit log.

## Migrations
`npm run migrate` applies pending migrations and an idempotent seed. Add a new file `server/migrations/00N_name.ts` and register it in `server/db.ts`. Never edit an applied migration.

## Backups and recovery
Hostinger provides automatic backups on web hosting plans. Before launch: schedule a daily `mysqldump` to off-server storage, test a restore into a scratch database, and keep `data/uploads` (or the CDN library) in the backup scope.
