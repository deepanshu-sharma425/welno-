// Creates or updates the database tables. Safe to run again. Usage: npm run db:migrate
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { getMigrations } from 'better-auth/db/migration';
import { authOptions } from '../src/server/auth.ts';

const sql = neon(process.env.DATABASE_URL!);
const schema = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
for (const statement of schema.split(';').map((s) => s.trim()).filter(Boolean)) await sql.query(statement);

// Better Auth keeps its own tables: user, session, account, verification and rateLimit.
const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(authOptions);
await runMigrations();
console.log(`Database is up to date. Login tables created: ${toBeCreated.length}, changed: ${toBeAdded.length}.`);
