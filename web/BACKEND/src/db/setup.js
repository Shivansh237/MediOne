// Creates or updates the database tables. Safe to run on every deploy.
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool } from '../lib/db.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function applySchema(db = pool) {
  const sql = await readFile(path.join(here, 'schema.sql'), 'utf8');
  await db.query(sql);
}

const runDirectly = process.argv[1] === fileURLToPath(import.meta.url);

if (runDirectly) {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set. Copy .env.example to .env first.');
    process.exit(1);
  }
  applySchema()
    .then(() => console.log('Database schema is up to date.'))
    .catch((error) => {
      console.error('Schema setup failed:', error.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
