import { neon, neonConfig } from "@neondatabase/serverless";

// Optional: point the driver at a local Neon-compatible HTTP proxy (for offline development).
if (process.env.NEON_FETCH_ENDPOINT) neonConfig.fetchEndpoint = process.env.NEON_FETCH_ENDPOINT;

/** Returns a Neon SQL client, or null when DATABASE_URL is not set. */
export function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return neon(url);
}

/** Same as getSql() but throws a clear error when the DB is not configured. */
export function requireSql() {
  const sql = getSql();
  if (!sql) throw new Error("DATABASE_URL is not set");
  return sql;
}
