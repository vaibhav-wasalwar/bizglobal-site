// Applies db/update-plan-prices.sql to the Neon database and prints the plans.
// Usage: npm run db:prices   (reads DATABASE_URL from .env)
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
await pool.query(readFileSync("db/update-plan-prices.sql", "utf8"));
const { rows } = await pool.query("SELECT slug, name, price_monthly, price_yearly FROM plans ORDER BY sort, id");
console.table(rows);
await pool.end();
console.log("Plan prices updated.");
