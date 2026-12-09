// Creates tables and seeds plans in your Neon database.
// Usage: DATABASE_URL=... npm run db:setup   (or put it in .env)
import { readFileSync, existsSync } from "node:fs";
import { Pool } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL && existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Add it to .env first.");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
for (const file of ["db/schema.sql", "db/seed.sql"]) {
  await pool.query(readFileSync(file, "utf8"));
  console.log(`✓ ran ${file}`);
}
await pool.end();
console.log("Database ready.");
