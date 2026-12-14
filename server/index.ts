import { loadConfig } from './config.js';
import { createDb, migrate } from './db.js';
import { seed } from './seed.js';
import { createApp } from './app.js';

// No top-level await: Hostinger's LiteSpeed Node runner loads this file with require().
async function main() {
  const config = loadConfig();
  const db = createDb(config);
  const applied = await migrate(db);
  if (applied.length) console.log(`[porchlight] migrations applied: ${applied.join(', ')}`);
  await seed(db, config);
  createApp(db, config).listen(config.port, () => {
    console.log(`[porchlight] ${config.env} server on :${config.port} (db: ${config.db.client})`);
  });
}

main().catch((err) => {
  console.error('[porchlight] startup failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
