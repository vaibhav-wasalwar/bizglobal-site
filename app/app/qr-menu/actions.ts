"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireModule } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { importMenu, parseMenuFile } from "@/lib/menu-io";
import { toJain, toSpice } from "@/lib/dish-info";
import { normalizeStandee } from "@/lib/standee";
import { ensureStandeeTable } from "@/lib/standee-db";
import type { ActionState } from "../actions";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const done = (message: string): ActionState => { revalidatePath("/app", "layout"); return { ok: true, message }; };
const back = (tab = "items"): never => { revalidatePath("/app", "layout"); redirect(`/app/qr-menu?tab=${tab}`); };

export async function saveItem(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("qr_menu", "full");
  const sql = requireSql();
  const name = str(f, "name", 120);
  if (!name) return { error: "Item name is required." };
  const price = Number(f.get("price"));
  if (!(price >= 0) || str(f, "price") === "") return { error: "Enter a valid price." };
  const gstRaw = str(f, "gst_rate", 5);
  const gst = gstRaw === "" ? 5 : Number(gstRaw);
  if (!(gst >= 0 && gst <= 28)) return { error: "GST should be between 0 and 28%." };
  const stockRaw = str(f, "stock", 10);
  const stock = stockRaw === "" ? null : Math.max(0, Number(stockRaw) || 0);
  const img = str(f, "image_url", 500);
  if (img && !/^https:\/\/\S+$/i.test(img)) return { error: "The photo link must start with https://" };
  const cat = Number(f.get("category_id")) || null;
  const id = Number(f.get("id")) || 0;
  const type = str(f, "type", 10);
  const v = {
    desc: str(f, "description", 300), veg: type === "veg", egg: type === "egg", available: f.get("available") === "on",
    on_menu: f.get("on_menu") === "on", bestseller: f.get("bestseller") === "on", sort: Math.floor(Number(f.get("sort")) || 0),
    spice: toSpice(f.get("spice")), jain: toJain(f.get("jain")), ingredients: str(f, "ingredients", 400),
  };
  if (id) {
    const [old] = await sql`SELECT name, price FROM menu_items WHERE id = ${id} AND business_id = ${biz.id}`;
    await sql`UPDATE menu_items SET name = ${name}, description = ${v.desc}, price = ${price}, gst_rate = ${gst}, veg = ${v.veg}, egg = ${v.egg},
              available = ${v.available}, on_menu = ${v.on_menu}, bestseller = ${v.bestseller}, image_url = ${img}, sort = ${v.sort}, stock = ${stock},
              spice = ${v.spice}, jain = ${v.jain}, ingredients = ${v.ingredients}, info_checked = true,
              category_id = (SELECT id FROM menu_categories WHERE id = ${cat} AND business_id = ${biz.id})
              WHERE id = ${id} AND business_id = ${biz.id}`;
    if (old) logActivity(me, "qr_menu", Number(old.price) !== price ? `Changed price: ${name} ₹${Number(old.price)} to ₹${price}` : `Changed menu item: ${name}`);
  } else {
    await sql`INSERT INTO menu_items (business_id, category_id, name, description, price, gst_rate, veg, egg, available, on_menu, bestseller, image_url, sort, stock, spice, jain, ingredients)
              VALUES (${biz.id}, (SELECT id FROM menu_categories WHERE id = ${cat} AND business_id = ${biz.id}), ${name}, ${v.desc}, ${price}, ${gst},
                      ${v.veg}, ${v.egg}, ${v.available}, ${v.on_menu}, ${v.bestseller}, ${img}, ${v.sort}, ${stock}, ${v.spice}, ${v.jain}, ${v.ingredients})`;
    logActivity(me, "qr_menu", `Added menu item: ${name} ₹${price}`);
  }
  back();
  return {};
}

/** Sets "available" from the checkbox on the item list. */
export async function setAvailable(f: FormData) {
  const { me, biz } = await requireModule("qr_menu", "full");
  const [i] = await requireSql()`UPDATE menu_items SET available = ${f.get("available") === "on"} WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING name, available`;
  if (i) logActivity(me, "qr_menu", `Marked ${i.name} ${i.available ? "available" : "sold out"}`);
  revalidatePath("/app", "layout");
}
/** "Looks right": staff checked the suggested details of one dish (or of every dish, when no id is sent). */
export async function confirmInfo(f: FormData) {
  const { me, biz } = await requireModule("qr_menu", "full");
  const id = Number(f.get("id")) || null;
  await requireSql()`UPDATE menu_items SET info_checked = true WHERE business_id = ${biz.id} AND NOT info_checked AND (${id}::bigint IS NULL OR id = ${id}::bigint)`;
  logActivity(me, "qr_menu", id ? "Checked the details of a dish" : "Checked the details of all dishes");
  revalidatePath("/app", "layout");
}
export async function deleteItem(f: FormData) {
  const { me, biz } = await requireModule("qr_menu", "full");
  const [i] = await requireSql()`DELETE FROM menu_items WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING name`;
  if (i) logActivity(me, "qr_menu", `Deleted menu item: ${i.name}`);
  back();
}

export async function saveCategory(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("qr_menu", "full");
  const sql = requireSql();
  const name = str(f, "name", 60);
  if (!name) return { error: "Category name is required." };
  const id = Number(f.get("id")) || 0;
  const sortRaw = str(f, "sort", 6);
  const [dup] = await sql`SELECT 1 FROM menu_categories WHERE business_id = ${biz.id} AND lower(name) = lower(${name}) AND id <> ${id}`;
  if (dup) return { error: `You already have a category called ${name}.` };
  if (id) await sql`UPDATE menu_categories SET name = ${name}, sort = coalesce(${sortRaw === "" ? null : Math.floor(Number(sortRaw) || 0)}::int, sort)
                    WHERE id = ${id} AND business_id = ${biz.id}`;
  else await sql`INSERT INTO menu_categories (business_id, name, sort)
                 VALUES (${biz.id}, ${name}, (SELECT coalesce(max(sort), 0) + 1 FROM menu_categories WHERE business_id = ${biz.id}))`;
  logActivity(me, "qr_menu", `${id ? "Changed" : "Added"} menu category: ${name}`);
  back();
  return {};
}
/** Deletes a category. Its items stay and move to "Other items". */
export async function deleteCategory(f: FormData) {
  const { me, biz } = await requireModule("qr_menu", "full");
  const [c] = await requireSql()`DELETE FROM menu_categories WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING name`;
  if (c) logActivity(me, "qr_menu", `Deleted menu category: ${c.name}`);
  back();
}

/** Adds tables in bulk: prefix + numbers from..to, e.g. "Table 1" … "Table 10". */
export async function addTables(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("qr_menu", "full");
  const prefix = str(f, "name", 24);
  const from = Math.floor(Number(f.get("from"))), toRaw = str(f, "to", 6);
  const to = toRaw === "" ? from : Math.floor(Number(toRaw));
  let names: string[];
  if (str(f, "from") === "") {
    if (!prefix) return { error: "Enter a name, for example Table, and the numbers From and To." };
    names = [prefix];
  }
  else {
    if (!(from >= 0 && to >= from)) return { error: "“To” should be the same as or bigger than “From”." };
    if (to - from >= 100) return { error: "Add up to 100 tables at a time." };
    names = Array.from({ length: to - from + 1 }, (_, i) => `${prefix} ${from + i}`.trim());
  }
  const r = await requireSql()`INSERT INTO dining_tables (business_id, name) SELECT ${biz.id}, n FROM unnest(${names}::text[]) AS n
                               ON CONFLICT DO NOTHING RETURNING id`;
  const skipped = names.length - r.length;
  if (!r.length) return { error: names.length === 1 ? `You already have ${names[0]}.` : "All of these tables already exist." };
  logActivity(me, "qr_menu", `Added ${r.length} table${r.length > 1 ? "s" : ""}`);
  return done(`${r.length} table${r.length > 1 ? "s" : ""} added.${skipped ? ` ${skipped} already existed.` : ""}`);
}
export async function renameTable(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("qr_menu", "full");
  const name = str(f, "name", 30);
  if (!name) return { error: "Table name is required." };
  try {
    await requireSql()`UPDATE dining_tables SET name = ${name} WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  } catch {
    return { error: `You already have a table called ${name}.` };
  }
  logActivity(me, "qr_menu", `Renamed a table to ${name}`);
  back("tables");
  return {};
}
export async function deleteTable(f: FormData) {
  const { me, biz } = await requireModule("qr_menu", "full");
  const [t] = await requireSql()`DELETE FROM dining_tables WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING name`;
  if (t) logActivity(me, "qr_menu", `Deleted table ${t.name}`);
  back("tables");
}

export async function uploadMenu(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("qr_menu", "full");
  const file = f.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose an .xlsx or .csv file first." };
  if (file.size > 5 * 1024 * 1024) return { error: "The file is too big (5 MB max)." };
  if (/\.(xls|numbers|ods)$/i.test(file.name)) return { error: "Please save the file as .xlsx (Excel Workbook) or .csv and upload again." };
  const replace = f.get("mode") === "replace";
  if (replace && me.role !== "owner") return { error: "Only the owner can replace the whole menu." };
  const { items, errors } = await parseMenuFile(file);
  if (errors.length) return { error: `Nothing was changed. Please fix these and upload again: ${errors.slice(0, 6).join(" ")}${errors.length > 6 ? ` …and ${errors.length - 6} more.` : ""}` };
  if (!items.length) return { error: "No items found in the file." };
  const r = await importMenu(biz.id, items, replace);
  logActivity(me, "qr_menu", replace ? `Replaced the whole menu: ${r.added} items` : `Uploaded a menu file: ${r.added} added, ${r.updated} updated`);
  return done(replace ? `Menu replaced: ${r.added} items.` : `${r.added} new item${r.added === 1 ? "" : "s"} added, ${r.updated} updated.`);
}

/** Logo on the guest menu. It is shared with the printed standee, whose colours stay as they are. */
export async function saveMenuLogo(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("qr_menu", "full");
  if (me.role !== "owner") return { error: "Only the owner can change the logo." };
  const show = f.get("menu_logo") === "on";
  const logo = String(f.get("logo") ?? ""); // only sent when a new one was chosen
  await ensureStandeeTable();
  const sql = requireSql();
  if (!logo) {
    await sql`INSERT INTO qr_standee (business_id, settings) VALUES (${biz.id}, ${JSON.stringify({ menu_logo: show })}::jsonb)
      ON CONFLICT (business_id) DO UPDATE SET settings = qr_standee.settings || EXCLUDED.settings, updated_at = now()`;
  } else {
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo)) return { error: "The logo must be a PNG, JPG or WebP image." };
    if (logo.length > 400_000) return { error: "The logo is too large. Try a smaller image." };
    let colors: unknown;
    try { colors = JSON.parse(String(f.get("colors") ?? "{}")); } catch { return { error: "Something went wrong. Reload and try again." }; }
    const s = { ...normalizeStandee(colors), menu_logo: show };
    // First logo ever: the standee starts with its colours. Later: only the logo and what it sits on change.
    await sql`INSERT INTO qr_standee (business_id, settings, logo) VALUES (${biz.id}, ${JSON.stringify(s)}::jsonb, ${logo})
      ON CONFLICT (business_id) DO UPDATE SET settings = qr_standee.settings || ${JSON.stringify({ menu_logo: show, plate: s.plate })}::jsonb,
        logo = EXCLUDED.logo, updated_at = now()`;
  }
  logActivity(me, "qr_menu", "Changed the menu logo");
  return done(show ? "Saved. Your logo is on the QR menu." : "Saved. The logo is hidden on the QR menu.");
}

export async function saveMenuSettings(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("qr_menu", "full");
  if (me.role !== "owner") return { error: "Only the owner can change these settings." };
  const gstin = str(f, "gstin", 15).toUpperCase();
  if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) return { error: "A GSTIN has 15 letters and numbers." };
  await requireSql()`UPDATE businesses SET menu_ordering = ${f.get("menu_ordering") === "on"}, menu_show_prices = ${f.get("menu_show_prices") === "on"},
    menu_footer = ${str(f, "menu_footer", 300)}, gstin = ${gstin}, address = ${str(f, "address", 200)}, phone = ${str(f, "phone", 20)},
    gst_inclusive = ${f.get("gst_inclusive") === "inclusive"} WHERE id = ${biz.id}`;
  logActivity(me, "qr_menu", "Changed the QR menu settings");
  return done("Settings saved.");
}
