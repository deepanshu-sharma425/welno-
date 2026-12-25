import { neon } from '@neondatabase/serverless';

let client: ReturnType<typeof neon> | undefined;

/** Neon over HTTP: one round trip per query, no connection to open. */
export function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  return (client ??= neon(url));
}
