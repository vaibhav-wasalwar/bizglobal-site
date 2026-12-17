"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireModule, todayIST } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { addItem, cancelPurchase, closeBatch, listItems, logWaste, saveCount, savePurchase, undoWaste, WASTE_REASONS, HOUR, type Counted, type PurchaseLine } from "@/lib/inventory";
import { isUnit, lifeHours, showQty, toBase, UNITS } from "@/lib/stock-units";
import { GROUPS, nextCode } from "@/lib/stock-art";
import type { ActionState } from "../actions";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const done = (message: string): ActionState => { revalidatePath("/app", "layout"); return { ok: true, message }; };
const BAD_LIFE = "Shelf life should be a number of days or hours, or empty if it doesn't expire.";
/** Rows a form sends as JSON in one hidden field. */
function rows(f: FormData, k: string): Record<string, unknown>[] {
  try { const v = JSON.parse(String(f.get(k) || "[]")); return Array.isArray(v) ? v.filter((x) => x && typeof x === "object").slice(0, 100) : []; } catch { return []; }
}

export async function saveItem(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("inventory", "full");
  const id = Number(f.get("id")) || 0;
  const name = str(f, "name", 80);
  if (!name) return { error: "Write the item's name." };
  const life = lifeHours(f.get("life"), f.get("life_unit"));
  if (life === undefined) return { error: BAD_LIFE };
  const sql = requireSql();
  // The unit stays the same once an item exists, because its stock and recipes are measured in it.
  const unit = id ? (await sql`SELECT unit FROM inventory_items WHERE id = ${id} AND business_id = ${biz.id} AND active`)[0]?.unit : f.get("unit");
  if (!isUnit(unit)) return { error: id ? "That item was removed." : "Pick how the item is measured." };
  const big = UNITS[unit].opts[0].v;
  const low = str(f, "low") ? toBase(str(f, "low"), big, unit) : 0;
  if (low === null) return { error: "The low-stock level should be a number, 0 or more." };
  const [same] = await sql`SELECT 1 FROM inventory_items WHERE business_id = ${biz.id} AND active AND lower(name) = lower(${name}) AND id <> ${id}`;
  if (same) return { error: `${name} is already on your list.` };
  const group = GROUPS.includes(str(f, "group")) ? str(f, "group") : "";
  const photo = str(f, "photo", 40_000);
  if (photo && (photo.length > 30_000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo))) return { error: "That photo can't be used. Pick a JPG or PNG." };
  const codes = (await sql`SELECT code FROM inventory_items WHERE business_id = ${biz.id} AND active AND code <> '' AND id <> ${id}`).map((r) => String(r.code));
  const code = str(f, "code", 20).toUpperCase() || nextCode(group, codes);
  if (codes.includes(code)) return { error: `Code ${code} is already used by another item.` };
  const price = Number(str(f, "price") || 0);
  if (!(price >= 0) || price > 1e7) return { error: "That price doesn't look right." };
  const cost = price / UNITS[unit].bigSize;
  if (id) {
    await sql`UPDATE inventory_items SET cost = ${cost}, name = ${name}, code = ${code}, item_group = ${group}, photo = ${photo}, low_level = ${low}, shelf_life_hours = ${life} WHERE id = ${id} AND business_id = ${biz.id}`;
    logActivity(me, "inventory", `Changed item: ${name}`);
    return done("Saved. A new shelf life counts for stock you add from now on.");
  }
  const qty = str(f, "qty") ? toBase(str(f, "qty"), big, unit) : 0;
  if (qty === null) return { error: "Stock on the shelf should be a number, 0 or more." };
  await addItem(biz.id, me.id, { name, code, group, photo, unit, low, life, qty, cost });
  logActivity(me, "inventory", `Added item: ${name}`);
  return done(`${name} added.`);
}

/** Takes an item off the list, and out of every recipe. Its past wastage and purchases stay in the totals. */
export async function removeItem(f: FormData) {
  const { me, biz } = await requireModule("inventory", "full");
  const id = Number(f.get("id")) || 0;
  const sql = requireSql();
  const [gone] = await sql.transaction([
    sql`UPDATE inventory_items SET active = false WHERE id = ${id} AND business_id = ${biz.id} RETURNING name`,
    sql`DELETE FROM recipe_lines WHERE item_id = ${id} AND business_id = ${biz.id}`,
  ]);
  if (gone[0]) logActivity(me, "inventory", `Removed item: ${gone[0].name}`);
  revalidatePath("/app", "layout");
}

export async function addPurchase(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("inventory", "full");
  const date = str(f, "date", 10), today = todayIST();
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) return { error: "Pick the purchase date." };
  if (date > today) return { error: "The purchase date can't be in the future." };
  const received = date === today ? new Date() : new Date(`${date}T12:00:00+05:30`);
  const items = new Map((await listItems(biz.id)).map((i) => [i.id, i]));
  const lines: PurchaseLine[] = [];
  for (const r of rows(f, "lines")) {
    const it = items.get(Number(r.item_id));
    if (!it) { if (r.item_id || r.qty || r.total) return { error: "Pick an item on every line." }; continue; }
    const qty = toBase(r.qty, r.unit, it.unit), total = Number(r.total || 0), life = lifeHours(r.life, r.life_unit);
    if (!qty) return { error: `How much ${it.name} did you buy?` };
    if (!(total >= 0) || total > 1e8) return { error: `The price for ${it.name} doesn't look right.` };
    if (life === undefined) return { error: BAD_LIFE };
    if (life !== null && received.getTime() + life * HOUR <= Date.now()) return { error: `${it.name} from that date is already past its shelf life. Change the date or the shelf life.` };
    lines.push({ item_id: it.id, qty, total: Math.round(total * 100) / 100, life });
  }
  if (!lines.length) return { error: "Add at least one item you bought." };
  const mode = ["cash", "upi", "bank", "card"].includes(str(f, "mode")) ? str(f, "mode") : "cash";
  await savePurchase(biz.id, me.id, { supplier: str(f, "supplier", 120), bill_no: str(f, "bill_no", 60), date, received, lines, expense: f.get("expense") === "on" ? mode : null });
  const bought = lines.slice(0, 3).map((l) => { const it = items.get(l.item_id)!; return `${it.name}, ${showQty(l.qty, it.unit)}`; }).join("; ");
  logActivity(me, "inventory", `Added purchase: ${bought}${lines.length > 3 ? ` and ${lines.length - 3} more` : ""}`);
  return done(`Purchase saved. ${lines.length === 1 ? `${items.get(lines[0].item_id)!.name} is` : `${lines.length} items are`} in stock.`);
}

export async function removePurchase(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("inventory", "full");
  const ok = await cancelPurchase(biz.id, me.id, Number(f.get("id")) || 0);
  if (ok) logActivity(me, "inventory", "Removed a purchase");
  return ok ? done("Removed.") : { error: "Some of it is already used, so it can't be removed. Correct it with a stock count." };
}

export async function saveRecipe(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("inventory", "full");
  const dish = Number(f.get("dish")) || 0;
  const sql = requireSql();
  const [m] = await sql`SELECT name FROM menu_items WHERE id = ${dish} AND business_id = ${biz.id}`;
  if (!m) return { error: "That dish is no longer on your menu." };
  const items = new Map((await listItems(biz.id)).map((i) => [i.id, i]));
  const lines = new Map<number, number>();
  for (const r of rows(f, "lines")) {
    const it = items.get(Number(r.item_id));
    if (!it) { if (r.item_id || r.qty) return { error: "Pick an ingredient on every line." }; continue; }
    const qty = toBase(r.qty, r.unit, it.unit);
    if (!qty) return { error: `How much ${it.name} goes into one dish?` };
    if (lines.has(it.id)) return { error: `${it.name} is on the list twice.` };
    lines.set(it.id, qty);
  }
  const json = JSON.stringify([...lines].map(([item_id, qty]) => ({ item_id, qty })));
  await sql.transaction([
    sql`DELETE FROM recipe_lines WHERE menu_item_id = ${dish} AND business_id = ${biz.id}`,
    sql`INSERT INTO recipe_lines (business_id, menu_item_id, item_id, qty) SELECT ${biz.id}, ${dish}, x.item_id, x.qty FROM jsonb_to_recordset(${json}::jsonb) AS x(item_id bigint, qty numeric)`,
  ]);
  logActivity(me, "inventory", `${lines.size ? "Changed" : "Cleared"} the recipe of ${m.name}`);
  return done(lines.size ? "Recipe saved. New bills for this dish now reduce stock." : "Recipe cleared. This dish no longer reduces stock.");
}

export async function addWaste(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("inventory", "full");
  const it = (await listItems(biz.id)).find((i) => i.id === Number(f.get("item_id")));
  if (!it) return { error: "Pick an item." };
  const qty = toBase(str(f, "qty"), f.get("unit"), it.unit);
  if (!qty) return { error: "How much was wasted?" };
  if (qty > it.stock) return { error: it.stock > 0 ? `You only have ${showQty(it.stock, it.unit)} of ${it.name} in stock. If there is more on the shelf, do a stock count first.` : `${it.name} has no stock here. Do a stock count first.` };
  const reason = WASTE_REASONS.includes(str(f, "reason")) ? str(f, "reason") : "Other";
  await logWaste(biz.id, me.id, it.id, qty, reason);
  logActivity(me, "inventory", `Logged waste: ${it.name}, ${showQty(qty, it.unit)} (${reason})`);
  return done(`${showQty(qty, it.unit)} of ${it.name} logged as waste.`);
}

export async function removeWaste(f: FormData) {
  const { me, biz } = await requireModule("inventory", "full");
  const ref = str(f, "ref", 36);
  if (!/^[0-9a-f-]{36}$/i.test(ref)) return;
  await undoWaste(biz.id, me.id, ref);
  logActivity(me, "inventory", "Removed a waste entry");
  revalidatePath("/app", "layout");
}

export async function finishBatch(f: FormData) {
  const { me, biz } = await requireModule("inventory", "full");
  await closeBatch(biz.id, me.id, Number(f.get("id")) || 0, f.get("how") === "waste");
  logActivity(me, "inventory", f.get("how") === "waste" ? "Moved an expiring batch to waste" : "Marked a batch as used up");
  revalidatePath("/app", "layout");
}

export async function countStock(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("inventory", "full");
  const list: Counted[] = [];
  for (const it of await listItems(biz.id)) {
    const v = str(f, `c_${it.id}`, 20);
    if (!v) continue;
    const q = toBase(v, f.get(`u_${it.id}`), it.unit);
    if (q === null) return { error: `The count for ${it.name} should be a number, 0 or more.` };
    list.push({ item_id: it.id, counted: q });
  }
  if (!list.length) return { error: "Type what is on the shelf for at least one item." };
  await saveCount(biz.id, me.id, list);
  logActivity(me, "inventory", `Saved a stock count for ${list.length} ${list.length === 1 ? "item" : "items"}`);
  return done(`Count saved for ${list.length} ${list.length === 1 ? "item" : "items"}. Stock now matches your shelf.`);
}
