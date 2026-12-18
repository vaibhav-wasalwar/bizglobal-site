/**
 * Rules for orders guests place from the table QR menu:
 * - A table is in use while it has unpaid orders (not billed, not cancelled). Another phone can't order on it.
 * - A phone with an unpaid order at one table can't order at another table.
 * - Orders with the same bill_group go on one bill; on a repeat order the guest picks "one bill" or "separate".
 * Orders taken by staff in the POS are never blocked.
 * While codes can't be sent (orderOtpOn() is false) nobody has proved their number, so an order counts only once the staff
 * accept it: until then it doesn't hold the table or the number, and only a few may wait at a time.
 */
import { requireSql } from "./db";
import { saveOrderLines } from "./orders";
import { normalizePhone } from "./users";
import { orderOtpOn } from "./whatsapp";

let cols: Promise<unknown> | null = null;
/** Adds the columns this feature needs if the database doesn't have them yet. */
export function ensureOrderColumns() {
  cols ??= (async () => {
    const sql = requireSql();
    const [c] = await sql`SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema = current_schema()
      AND ((table_name = 'orders' AND column_name = 'bill_group') OR (table_name = 'dining_tables' AND column_name IN ('lock_phone', 'lock_at')))`;
    if (c.n >= 3) return;
    await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS bill_group text`;
    await sql`ALTER TABLE dining_tables ADD COLUMN IF NOT EXISTS lock_phone text, ADD COLUMN IF NOT EXISTS lock_at timestamptz`;
  })().catch((e) => { cols = null; throw e; });
  return cols;
}

const RUNNING_HOURS = 24; // an unpaid order older than this is not offered as a "running bill"

/** "Table 5", "table5" and " 5 " are the same table. Takeaway, delivery and blank are not tables ("" = no lock). */
export const tableKey = (t: string) => (/^\s*(takeaway|delivery)/i.test(t) ? "" : t.toLowerCase().trim().replace(/^table\s*/, "").replace(/\s+/g, ""));

type Open = { id: number; table_name: string; phone: string; total: number; bill_group: string | null; at: number; unchecked: boolean };
export type Block = { kind: "table" } | { kind: "phone"; table: string };

async function openOrders(bizId: number): Promise<Open[]> {
  const rows = await requireSql()`SELECT id, table_name, phone, total, bill_group, created_at, source, status FROM orders
    WHERE business_id = ${bizId} AND status NOT IN ('billed', 'cancelled') ORDER BY id DESC`;
  return rows.map((o) => ({ id: Number(o.id), table_name: String(o.table_name), phone: normalizePhone(String(o.phone)), total: Number(o.total),
    bill_group: o.bill_group ? String(o.bill_group) : null, at: new Date(o.created_at as string).getTime(),
    unchecked: o.source === "qr" && o.status === "new" && !orderOtpOn() }));
}

/** Can this phone order at this table, and does it have a running bill there? `phone` must be normalized. */
export async function guestState(bizId: number, rawTable: string, phone: string) {
  await ensureOrderColumns();
  const sql = requireSql();
  const [open, tables] = await Promise.all([openOrders(bizId), sql`SELECT name, lock_phone, lock_at FROM dining_tables WHERE business_id = ${bizId}`]);
  const key = tableKey(rawTable);
  const dt = key ? tables.find((t) => tableKey(String(t.name)) === key) : undefined;
  const table = dt ? String(dt.name) : rawTable.trim().slice(0, 30);
  const here = open.filter((o) => (key ? tableKey(o.table_name) === key : !o.table_name.trim() && !table));

  let block: Block | null = null;
  if (key) {
    // "Change number" counts only while an order from before the change is still unpaid, so it ends by itself when the table is freed.
    const lockAt = dt?.lock_phone && dt.lock_at ? new Date(dt.lock_at as string).getTime() : 0;
    const override = lockAt && here.some((o) => o.at <= lockAt) ? String(dt!.lock_phone) : "";
    const phones = here.filter((o) => !o.unchecked).map((o) => o.phone).filter(Boolean); // staff orders without a number don't block the guest
    if (override ? override !== phone : phones.length > 0 && !phones.includes(phone)) block = { kind: "table" };
  }
  const elsewhere = open.find((o) => !o.unchecked && o.phone === phone && tableKey(o.table_name) && tableKey(o.table_name) !== key);
  if (!block && elsewhere) block = { kind: "phone", table: elsewhere.table_name };

  const last = here.find((o) => o.phone === phone && Date.now() - o.at < RUNNING_HOURS * 3600e3);
  // Orders without a group (from the POS, or before this feature) are one bill on the POS, so they are joined together.
  const same = last ? here.filter((o) => o.bill_group === last.bill_group) : [];
  const running = last ? { group: last.bill_group, ids: same.map((o) => o.id), count: same.length, total: Math.round(same.reduce((s, o) => s + o.total, 0) * 100) / 100 } : null;
  return { table, seen: open.map((o) => o.id), block, running };
}

/** With codes off: how many orders may wait for the staff at once, so a prankster can't flood the kitchen. Returns the message, or "". */
export async function tooManyWaiting(bizId: number, table: string, phone: string) {
  const waiting = (await openOrders(bizId)).filter((o) => o.unchecked), key = tableKey(table);
  return waiting.filter((o) => o.phone === phone).length >= 2 || (key && waiting.filter((o) => tableKey(o.table_name) === key).length >= 4) || waiting.length >= 40
    ? "Orders are already waiting for the staff to accept. Please ask the staff." : "";
}

/** The table number is only told to a guest whose phone was checked with a code. */
export const blockMessage = (b: Block, verified: boolean) =>
  b.kind === "table" ? "This table is in use. Please ask the staff."
    : verified ? `You have an open order at Table ${b.table.replace(/^table\s*/i, "")}. Please pay that bill first or ask the staff.`
      : "This number has an open order at another table. Please ask the staff.";

type Placed = { block: Block; order_id?: undefined; total?: undefined } | { block?: undefined; order_id: number; total: number };

/** Saves a guest order. Guest orders of one business are saved one at a time, so two phones can't take the same table together. */
export async function placeGuestOrder(bizId: number, o: {
  table: string; name: string; phone: string; note: string; lines: Parameters<typeof saveOrderLines>[1]; total: number; join: boolean;
}): Promise<Placed> {
  const sql = requireSql();
  for (let attempt = 0; attempt < 8; attempt++) {
    const st = await guestState(bizId, o.table, o.phone);
    if (st.block) return { block: st.block };
    const join = o.join && st.running ? st.running : null;
    const group = join?.group || crypto.randomUUID();
    const res = await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(hashtext('guest-order'), ${bizId}::int)`,
      sql`INSERT INTO orders (business_id, table_name, customer_name, phone, note, source, status, total, bill_group)
          SELECT ${bizId}, ${st.table}, ${o.name.slice(0, 60)}, ${o.phone}, ${o.note.trim().slice(0, 300)}, 'qr', 'new', ${o.total}, ${group}
          WHERE NOT EXISTS (SELECT 1 FROM orders WHERE business_id = ${bizId} AND source = 'qr' AND status NOT IN ('billed', 'cancelled') AND id <> ALL(${st.seen}::bigint[])) RETURNING id`,
    ]);
    const id = Number(res[1][0]?.id || 0);
    if (!id) continue; // another guest order came in since the check: check the rules again
    await saveOrderLines(id, o.lines);
    if (join && !join.group) await sql`UPDATE orders SET bill_group = ${group} WHERE id = ANY(${join.ids}) AND business_id = ${bizId} AND bill_group IS NULL`;
    return { order_id: id, total: o.total };
  }
  throw new Error("too many orders at once");
}
