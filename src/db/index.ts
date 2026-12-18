import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { SCHEMA_SQL } from './schema';

if (config.databasePath !== ':memory:') {
  fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
}

const db = new Database(config.databasePath);

db.pragma('journal_mode = WAL');
db.exec(SCHEMA_SQL);

// Databases created before the currency column was introduced need a lightweight migration.
const columns = db.prepare('PRAGMA table_info(receipts)').all() as { name: string }[];

if (!columns.some((column) => column.name === 'currency')) {
  db.exec('ALTER TABLE receipts ADD COLUMN currency TEXT');
}

export default db;
