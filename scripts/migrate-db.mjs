// Copies the whole BizGlobal database from DATABASE_URL (old) to NEW_DATABASE_URL (new).
// Usage:  node scripts/migrate-db.mjs            -> copy + verify (does not touch .env)
//         node scripts/migrate-db.mjs --switch   -> copy + verify, then point DATABASE_URL at the new database
// Never prints connection strings.
import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { Pool, neon } from "@neondatabase/serverless";

const env = {};
if (existsSync(".env")) for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/);
  if (m) env[m[1]] = m[2];
}
const OLD = process.env.DATABASE_URL || env.DATABASE_URL;
const NEW = process.env.NEW_DATABASE_URL || env.NEW_DATABASE_URL;
if (!OLD || !NEW) { console.error("Need DATABASE_URL and NEW_DATABASE_URL in .env."); process.exit(1); }
const host = (u) => { try { return new URL(u).hostname; } catch { return ""; } };
const region = (u) => (host(u).match(/\.([a-z]{2}-[a-z]+-\d)\./) || [, "unknown region"])[1];
if (host(OLD) === host(NEW)) { console.error("Old and new database are the same. Stopping."); process.exit(1); }
console.log(`Old database: ${region(OLD)}   New database: ${region(NEW)}`);

// Parent tables first, so foreign keys are satisfied.
const TABLES = ["plans", "addons", "demo_requests", "leads", "businesses", "users", "invites", "otp_codes", "password_resets",
  "customers", "menu_categories", "menu_items", "dining_tables", "bills", "bill_items", "visits", "feedback", "coupons",
  "orders", "order_items", "staff", "attendance", "salary_advances", "salary_payments", "expenses",
  "wa_settings", "wa_templates", "broadcasts", "wa_messages", "google_settings", "google_reviews", "keywords", "seo_content"];

const NO_ID = new Set(["invites", "password_resets", "wa_settings", "google_settings"]); // keyed by code / token / business

const retry = async (fn, tries = 4) => {
  for (let i = 1; ; i++) {
    try { return await fn(); } catch (e) { if (i >= tries) throw e; console.log(`  (database busy, retrying ${i}/${tries - 1})`); await new Promise((r) => setTimeout(r, 1500 * i)); }
  }
};

async function ping(url) {
  const sql = neon(url); const t = [];
  await sql`SELECT 1`;
  for (let i = 0; i < 6; i++) { const s = performance.now(); await sql`SELECT 1`; t.push(performance.now() - s); }
  t.sort((a, b) => a - b); return Math.round(t[3]);
}

const oldDb = new Pool({ connectionString: OLD });
const newDb = new Pool({ connectionString: NEW });

console.log("1/4 Creating tables on the new database…");
await retry(() => newDb.query(readFileSync("db/schema.sql", "utf8")));
const { rows: [{ n: existing }] } = await newDb.query("SELECT (SELECT count(*) FROM businesses) + (SELECT count(*) FROM users) AS n");
if (Number(existing) > 0 && !process.argv.includes("--overwrite")) {
  console.error("The new database already has businesses/users in it. Re-run with --overwrite to replace them. Stopping.");
  process.exit(1);
}

console.log("2/4 Copying data…");
const client = await newDb.connect();
try {
  await client.query("BEGIN");
  await client.query(`TRUNCATE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`);
  for (const t of TABLES) {
    let copied = 0, offset = 0;
    for (;;) {
      const { rows } = await retry(() => oldDb.query(`SELECT to_jsonb(x) AS r FROM ${t} x ORDER BY 1 LIMIT 1000 OFFSET ${offset}`));
      if (!rows.length) break;
      await client.query(`INSERT INTO ${t} SELECT * FROM jsonb_populate_recordset(null::${t}, $1::jsonb)`, [JSON.stringify(rows.map((r) => r.r))]);
      copied += rows.length; offset += rows.length;
      if (rows.length < 1000) break;
    }
    // Keep new ids continuing after the copied ones.
    if (!NO_ID.has(t)) await client.query(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), coalesce(max(id), 1), max(id) IS NOT NULL) FROM ${t}`);
    console.log(`  ${t.padEnd(18)} ${copied}`);
  }
  await client.query("COMMIT");
} catch (e) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("Copy failed, nothing was changed on the new database:", e.message);
  process.exit(1);
} finally { client.release(); }

console.log("3/4 Checking row counts match…");
let ok = true;
for (const t of TABLES) {
  const [a, b] = await Promise.all([retry(() => oldDb.query(`SELECT count(*)::int AS n FROM ${t}`)), newDb.query(`SELECT count(*)::int AS n FROM ${t}`)]);
  const same = a.rows[0].n === b.rows[0].n; ok &&= same;
  if (!same) console.log(`  MISMATCH ${t}: old ${a.rows[0].n}, new ${b.rows[0].n}`);
}
console.log(ok ? "  All 33 tables match." : "  Counts differ, not switching.");
await oldDb.end(); await newDb.end();

console.log("4/4 Speed test (typical time for one query from this computer)…");
const [po, pn] = [await ping(OLD), await ping(NEW)];
console.log(`  Old database: ${po} ms   New database: ${pn} ms`);

if (ok && process.argv.includes("--switch")) {
  copyFileSync(".env", ".env.before-migration");
  const out = readFileSync(".env", "utf8").split(/\r?\n/).map((line) => {
    if (/^\s*DATABASE_URL\s*=/.test(line)) return "# Old database (US), kept for rollback:\n# " + line.trim().replace(/^DATABASE_URL/, "OLD_DATABASE_URL");
    if (/^\s*NEW_DATABASE_URL\s*=/.test(line)) return line.trim().replace(/^NEW_DATABASE_URL/, "DATABASE_URL");
    return line;
  }).join("\n");
  writeFileSync(".env", out);
  console.log("Switched: DATABASE_URL now points to the new database (old one kept as a comment; backup in .env.before-migration). Restart the site.");
}
