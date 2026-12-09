// Adds a menu from a JSON file to one business's QR menu (add new items, update ones with the same category + name).
// Usage: node scripts/import-menu.mjs "<business name>" menu.json
import { readFileSync, existsSync } from "node:fs";
import { neon, neonConfig } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL && existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?([^"\r]*)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
if (process.env.NEON_FETCH_ENDPOINT) neonConfig.fetchEndpoint = process.env.NEON_FETCH_ENDPOINT;
if (!process.env.DATABASE_URL) { console.error("DATABASE_URL is not set."); process.exit(1); }
const [name, file] = process.argv.slice(2);
if (!name || !file) { console.error('Usage: node scripts/import-menu.mjs "<business name>" menu.json'); process.exit(1); }

const sql = neon(process.env.DATABASE_URL);
const items = JSON.parse(readFileSync(file, "utf8"));
const biz = /^\d+$/.test(name)
  ? await sql`SELECT id, name FROM businesses WHERE id = ${Number(name)}`
  : await sql`SELECT id, name FROM businesses WHERE lower(name) LIKE lower(${"%" + name + "%"}) ORDER BY (lower(name) = lower(${name})) DESC, id`;
if (!biz.length) {
  const all = await sql`SELECT name FROM businesses ORDER BY id`;
  console.error(`No business matches "${name}". Businesses: ${all.map((b) => b.name).join(", ")}`); process.exit(1);
}
if (biz.length > 1) {
  const rows = await sql`SELECT b.id, b.name, (SELECT count(*) FROM menu_items m WHERE m.business_id = b.id)::int AS items FROM businesses b WHERE b.id = ANY(${biz.map((b) => b.id)}) ORDER BY b.id`;
  console.error("Several businesses match. Run again with the id instead of the name:");
  for (const r of rows) console.error(`  id ${r.id}: ${r.name} (${r.items} menu items)`);
  process.exit(1);
}
const id = biz[0].id;
const [before] = await sql`SELECT (SELECT count(*) FROM menu_items WHERE business_id = ${id})::int AS items, (SELECT count(*) FROM menu_categories WHERE business_id = ${id})::int AS cats`;
const cats = [...new Map(items.map((i) => [i.category.toLowerCase(), i.category])).values()];
const res = await sql.transaction([
  sql`INSERT INTO menu_categories (business_id, name, sort)
      SELECT ${id}, n.name, (SELECT coalesce(max(sort), 0) FROM menu_categories WHERE business_id = ${id}) + n.ord
      FROM unnest(${cats}::text[]) WITH ORDINALITY AS n(name, ord)
      WHERE NOT EXISTS (SELECT 1 FROM menu_categories c WHERE c.business_id = ${id} AND lower(c.name) = lower(n.name))`,
  sql`WITH src AS (
        SELECT j.*, (SELECT c.id FROM menu_categories c WHERE c.business_id = ${id} AND lower(c.name) = lower(j.category) ORDER BY c.id LIMIT 1) AS cat_id
        FROM jsonb_to_recordset(${JSON.stringify(items)}::jsonb) AS j(category text, name text, price numeric, description text, veg boolean, egg boolean,
             image_url text, available boolean, bestseller boolean, sort int, gst_rate numeric)),
      upd AS (
        UPDATE menu_items m SET price = s.price, description = s.description, veg = s.veg, egg = s.egg, sort = s.sort, gst_rate = s.gst_rate, on_menu = true
        FROM src s WHERE m.business_id = ${id} AND m.category_id = s.cat_id AND lower(m.name) = lower(s.name)
        RETURNING m.id, lower(m.name) AS lname, m.category_id)
      INSERT INTO menu_items (business_id, category_id, name, description, price, gst_rate, veg, egg, image_url, available, bestseller, sort)
      SELECT ${id}, s.cat_id, s.name, s.description, s.price, s.gst_rate, s.veg, s.egg, s.image_url, s.available, s.bestseller, s.sort
      FROM src s WHERE NOT EXISTS (SELECT 1 FROM upd u WHERE u.category_id = s.cat_id AND u.lname = lower(s.name))
      RETURNING id`,
]);
const added = res[1].length;
const [after] = await sql`SELECT (SELECT count(*) FROM menu_items WHERE business_id = ${id})::int AS items, (SELECT count(*) FROM menu_categories WHERE business_id = ${id})::int AS cats`;
console.log(`Business: ${biz[0].name}`);
console.log(`Before: ${before.items} items in ${before.cats} categories`);
console.log(`Added ${added} items, updated ${items.length - added}.`);
console.log(`Now: ${after.items} items in ${after.cats} categories`);
