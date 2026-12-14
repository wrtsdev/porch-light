import http from 'node:http';
import type { RequestListener } from 'node:http';
import { loadConfig } from './config.js';
import { createDb, migrate } from './db.js';
import { seed } from './seed.js';
import { createApp } from './app.js';

// No top-level await: Hostinger's LiteSpeed Node runner loads this file with
// require() and expects listen() within 3 seconds, so we listen first and
// answer 503 until migrations and seeding have finished.
const config = loadConfig();
let handler: RequestListener | null = null;
let failed = false;

http
  .createServer((req, res) => {
    if (handler) return handler(req, res);
    res.writeHead(failed ? 500 : 503, { 'Content-Type': 'text/plain', 'Retry-After': '5' });
    res.end(failed ? 'Porch Light failed to start. Check the server logs.' : 'Porch Light is starting up. Please refresh in a few seconds.');
  })
  .listen(config.port, () => console.log(`[porchlight] ${config.env} listening on :${config.port}`));

async function main() {
  const db = createDb(config);
  const applied = await migrate(db);
  if (applied.length) console.log(`[porchlight] migrations applied: ${applied.join(', ')}`);
  await seed(db, config);
  handler = createApp(db, config) as unknown as RequestListener;
  console.log(`[porchlight] ready (db: ${config.db.client})`);
}

main().catch((err) => {
  failed = true;
  console.error('[porchlight] startup failed:', err instanceof Error ? err.message : err);
});
