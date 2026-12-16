import writeXlsxFile from "write-excel-file/node";
import { readSheet } from "read-excel-file/node";
import { requireSql } from "@/lib/db";
import { jainFromText, jainText, spiceFromText, spiceText, type Jain } from "@/lib/dish-info";

/** Columns of the menu spreadsheet, in order. * = required. */
export const MENU_COLUMNS = ["Category", "Item name", "Price", "Description", "Type", "Image link", "Available", "Bestseller", "Sort order", "GST %", "Spice level", "Jain", "Ingredients"] as const;

export const SAMPLE_ROWS: (string | number)[][] = [
  ["Beverages", "Masala chai", 40, "Ginger and cardamom tea", "Veg", "", "Yes", "Yes", 1, 5, "No", "", "Tea, milk, ginger, cardamom, sugar"],
  ["Beverages", "Cold coffee", 120, "", "Veg", "", "Yes", "No", 2, 5, "No", "Yes", "Coffee, milk, sugar"],
  ["Snacks", "Egg sandwich", 90, "Grilled, with mint chutney", "Egg", "", "Yes", "No", 1, 5, "Mild", "No", "Bread, egg, mint chutney, onion"],
  ["Mains", "Chicken biryani", 260, "", "Non-veg", "", "Yes", "Yes", 1, 5, "Medium", "No", "Basmati rice, chicken, onion, curd, spices"],
];

type Item = { category: string; name: string; price: number; description: string; veg: boolean; egg: boolean; image_url: string;
  available: boolean; bestseller: boolean; sort: number; gst_rate: number;
  /* null = the file has no such column, so keep what the dish already has */ spice: number | null; jain: Jain | null; ingredients: string | null };

const typeLabel = (veg: boolean, egg: boolean) => (veg ? "Veg" : egg ? "Egg" : "Non-veg");

/** The business's current menu as spreadsheet rows (header first). */
export async function menuRows(bizId: number): Promise<(string | number)[][]> {
  const rows = await requireSql()`
    SELECT coalesce(c.name, '') AS category, i.name, i.price, i.description, i.veg, i.egg, i.image_url, i.available, i.bestseller, i.sort, i.gst_rate, i.spice, i.jain, i.ingredients
    FROM menu_items i LEFT JOIN menu_categories c ON c.id = i.category_id
    WHERE i.business_id = ${bizId} ORDER BY c.sort NULLS LAST, c.name, i.sort, i.name`;
  return [[...MENU_COLUMNS], ...rows.map((r) => [String(r.category), String(r.name), Number(r.price), String(r.description), typeLabel(!!r.veg, !!r.egg),
    String(r.image_url), r.available ? "Yes" : "No", r.bestseller ? "Yes" : "No", Number(r.sort), Number(r.gst_rate),
    spiceText(r.spice), jainText(r.jain), String(r.ingredients)])];
}

export async function xlsxBuffer(rows: (string | number)[][]) {
  const data = rows.map((r, n) => r.map((v) => (n === 0 ? { value: String(v), fontWeight: "bold" as const } : { value: v })));
  return writeXlsxFile(data, { columns: MENU_COLUMNS.map((c) => ({ width: c === "Description" || c === "Image link" || c === "Ingredients" ? 36 : c === "Item name" ? 26 : 14 })) }).toBuffer();
}

/** Minimal CSV parser (quotes, commas and new lines inside quotes). */
function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); out.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); out.push(row); }
  return out;
}

const yes = (v: string, dflt: boolean) => (v === "" ? dflt : /^(y|yes|true|1|available|on)$/i.test(v));
const norm = (s: string) => s.toLowerCase().replace(/[^a-z%]/g, "");

/** Reads an uploaded .xlsx or .csv file into menu items. Returns per-row errors in plain words. */
export async function parseMenuFile(file: File): Promise<{ items: Item[]; errors: string[] }> {
  const buf = Buffer.from(await file.arrayBuffer());
  const isCsv = !(buf[0] === 0x50 && buf[1] === 0x4b); // .xlsx files are zip files ("PK")
  let grid: string[][];
  try {
    grid = isCsv ? parseCsv(buf.toString("utf8"))
      : (await readSheet(buf)).map((r) => r.map((v) => (v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v))));
  } catch {
    return { items: [], errors: ["We couldn't read this file. Please upload the .xlsx or .csv template."] };
  }
  grid = grid.map((r) => r.map((c) => String(c ?? "").trim())).filter((r) => r.some((c) => c));
  if (!grid.length) return { items: [], errors: ["The file is empty."] };

  const head = grid[0].map(norm);
  const col = (name: string) => head.indexOf(norm(name));
  const idx = Object.fromEntries(MENU_COLUMNS.map((c) => [c, col(c)])) as Record<(typeof MENU_COLUMNS)[number], number>;
  if (idx["Item name"] < 0 || idx["Price"] < 0 || idx["Category"] < 0)
    return { items: [], errors: ["The first row must have the column names: Category, Item name, Price (download the template to see the layout)."] };

  const items: Item[] = [], errors: string[] = [];
  const seen = new Set<string>();
  grid.slice(1).forEach((r, n) => {
    const line = n + 2;
    const get = (c: (typeof MENU_COLUMNS)[number]) => (idx[c] >= 0 ? r[idx[c]] ?? "" : "");
    const name = get("Item name").slice(0, 120), category = get("Category").slice(0, 60);
    const price = Number(get("Price").replace(/[₹,\s]/g, ""));
    if (!name) return errors.push(`Row ${line}: item name is missing.`);
    if (!category) return errors.push(`Row ${line} (${name}): category is missing.`);
    if (!(price >= 0) || get("Price") === "") return errors.push(`Row ${line} (${name}): price should be a number.`);
    const key = `${category.toLowerCase()}|${name.toLowerCase()}`;
    if (seen.has(key)) return errors.push(`Row ${line}: ${name} appears twice in ${category}.`);
    seen.add(key);
    const type = get("Type").toLowerCase();
    const gstRaw = get("GST %");
    const gst = gstRaw === "" ? 5 : Number(gstRaw.replace("%", ""));
    if (!(gst >= 0 && gst <= 28)) return errors.push(`Row ${line} (${name}): GST should be between 0 and 28.`);
    const img = get("Image link");
    if (img && !/^https:\/\/\S+$/i.test(img)) return errors.push(`Row ${line} (${name}): the image link must start with https://`);
    const spice = idx["Spice level"] < 0 ? null : spiceFromText(get("Spice level"));
    if (idx["Spice level"] >= 0 && spice === null) return errors.push(`Row ${line} (${name}): spice level should be No, Mild, Medium or Hot.`);
    const jain = idx.Jain < 0 ? null : jainFromText(get("Jain"));
    if (idx.Jain >= 0 && jain === null) return errors.push(`Row ${line} (${name}): Jain should be Yes, No or On request.`);
    items.push({
      category, name, price: Math.round(price * 100) / 100, description: get("Description").slice(0, 300),
      veg: !/non|egg|nv/.test(type), egg: /egg/.test(type), image_url: img.slice(0, 500),
      available: yes(get("Available"), true), bestseller: yes(get("Bestseller"), false),
      sort: Math.floor(Number(get("Sort order")) || 0), gst_rate: gst,
      spice, jain, ingredients: idx.Ingredients < 0 ? null : get("Ingredients").slice(0, 400),
    });
  });
  if (items.length > 2000) return { items: [], errors: ["Please keep the file under 2,000 items."] };
  return { items, errors };
}

/** Adds/updates (or replaces) the menu. Same category + item name = update. Runs as one statement batch. */
export async function importMenu(bizId: number, items: Item[], replace: boolean) {
  const sql = requireSql();
  const cats = [...new Map(items.map((i) => [i.category.toLowerCase(), i.category])).values()];
  const payload = JSON.stringify(items);
  const queries = [
    ...(replace ? [sql`DELETE FROM menu_items WHERE business_id = ${bizId}`, sql`DELETE FROM menu_categories WHERE business_id = ${bizId}`] : []),
    // New categories, in file order.
    sql`INSERT INTO menu_categories (business_id, name, sort)
        SELECT ${bizId}, n.name, (SELECT coalesce(max(sort), 0) FROM menu_categories WHERE business_id = ${bizId}) + n.ord
        FROM unnest(${cats}::text[]) WITH ORDINALITY AS n(name, ord)
        WHERE NOT EXISTS (SELECT 1 FROM menu_categories c WHERE c.business_id = ${bizId} AND lower(c.name) = lower(n.name))`,
    sql`WITH src AS (
          SELECT j.*, (SELECT c.id FROM menu_categories c WHERE c.business_id = ${bizId} AND lower(c.name) = lower(j.category) ORDER BY c.id LIMIT 1) AS cat_id
          FROM jsonb_to_recordset(${payload}::jsonb) AS j(category text, name text, price numeric, description text, veg boolean, egg boolean,
               image_url text, available boolean, bestseller boolean, sort int, gst_rate numeric, spice int, jain text, ingredients text)),
        upd AS (
          UPDATE menu_items m SET price = s.price, description = s.description, veg = s.veg, egg = s.egg, image_url = s.image_url,
                 available = s.available, bestseller = s.bestseller, sort = s.sort, gst_rate = s.gst_rate, on_menu = true,
                 spice = coalesce(s.spice, m.spice), jain = coalesce(s.jain, m.jain), ingredients = coalesce(s.ingredients, m.ingredients)
          FROM src s WHERE m.business_id = ${bizId} AND m.category_id = s.cat_id AND lower(m.name) = lower(s.name)
          RETURNING m.id, lower(m.name) AS lname, m.category_id)
        INSERT INTO menu_items (business_id, category_id, name, description, price, gst_rate, veg, egg, image_url, available, bestseller, sort, spice, jain, ingredients)
        SELECT ${bizId}, s.cat_id, s.name, s.description, s.price, s.gst_rate, s.veg, s.egg, s.image_url, s.available, s.bestseller, s.sort, coalesce(s.spice, 0), coalesce(s.jain, ''), coalesce(s.ingredients, '')
        FROM src s WHERE NOT EXISTS (SELECT 1 FROM upd u WHERE u.category_id = s.cat_id AND u.lname = lower(s.name))
        RETURNING id`,
  ];
  const res = await sql.transaction(queries);
  const added = (res[res.length - 1] as unknown[]).length;
  return { added, updated: items.length - added };
}
