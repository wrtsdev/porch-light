# Porch Light Studios — v0.1

## Run the prototype
Open index.html in a current desktop browser. No installation or internet is needed. On mobile, download the file and use a browser that can execute local HTML; alternatively host the folder on a static test site. You can also serve it locally: `python -m http.server 8000` from this directory and open http://localhost:8000.

Home and Discover show a 40-episode development catalog. Three episodes are free; others have demo unlocks at 20 test credits. Profile lets you replenish test credits and reset viewing state. Studio imports an MP4 or WebM file for an episode. The video remains in memory for the current tab only. Watchlist, demo credit balance, unlocks and completed episodes persist in browser local storage where permitted. No external data is sent. There is no real login, billing, public video hosting, or production footage. The art is CSS illustration, not a scene from the show. JavaScript syntax checked; interactive device/browser testing not performed.

## Engineering handoff
Use the prototype as a visual/behavioral reference, not a production security architecture. Suggested stack: mobile-first Next.js web MVP, later Expo/React Native, Supabase Postgres/Auth, managed video hosting such as Mux, web payment provider and native in-app purchase integration where required. Verify current provider terms/prices before selection.

Core entities: series, episodes (draft/review/published; asset ID, duration, caption track, access tier), profiles, watch_progress, watchlist, entitlements, ledger_transactions, assets, rights_records. Server validates entitlements; signed playback tokens; row-level policies; payment webhook idempotency; never trust a client balance. Admin role controls asset import, processing, preview, publication and rollback. No public preview of unpublished assets. Analytics events: episode_start, episode_complete, next_episode_start, paywall_view, purchase_completed, subscription_cancelled.

First build acceptance criteria: authenticate securely; publish an authorized vertical video with captions; list only published episodes; play free episodes; enforce paid entitlements server-side; save watchlist and progress across devices; validate payment events in sandbox; provide account deletion and accessible navigation. Before launch: test mobile devices, terms/privacy/age ratings, commercial content rights, payment and store rules, moderation, monitoring, backup and incident process.

Production packet: PRODUCTION.md. The first five episode labels are proposed development placeholders. Do not treat all 40 episodes as finished content. Pricing and free-episode count are demo assumptions.
