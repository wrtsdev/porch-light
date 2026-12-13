import { loadConfig } from './config.js';
import { createDb, migrate } from './db.js';
import { seed } from './seed.js';

const config = loadConfig();
const db = createDb(config);
const applied = await migrate(db);
console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database already up to date.');
await seed(db, config);
console.log('Seed check complete.');
await db.destroy();
