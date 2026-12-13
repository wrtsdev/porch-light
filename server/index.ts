import { loadConfig } from './config.js';
import { createDb, migrate } from './db.js';
import { seed } from './seed.js';
import { createApp } from './app.js';

const config = loadConfig();
const db = createDb(config);
const applied = await migrate(db);
if (applied.length) console.log(`[porchlight] migrations applied: ${applied.join(', ')}`);
await seed(db, config);
createApp(db, config).listen(config.port, () => {
  console.log(`[porchlight] ${config.env} server on :${config.port} (db: ${config.db.client})`);
});
