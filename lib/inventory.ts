import { requireSql } from "./db";
import { n } from "./biz";
import type { Unit } from "./stock-units";

// Inventory. stock_moves is the record of every change; stock_batches.qty_left is what is left of each lot.
// Every change runs through run(), which handles one business at a time, so two bills can't take the same stock.
type Sql = ReturnType<typeof requireSql>;
type Frag = ReturnType<Sql>;

export const WASTE_REASONS = ["Spoiled", "Burnt or cooking mistake", "Spilled or dropped", "Customer return", "Expired", "Other"];
export const HOUR = 3600e3;

async function run(bizId: number, steps: (sql: Sql) => Frag[]) {
  const sql = requireSql();
  return sql.transaction([sql`SELECT pg_advisory_xact_lock(7301, ${bizId}::int)`, ...steps(sql), settle(sql, bizId), sweep(sql, bizId)]);
}

/** Stock sold before its purchase was entered is taken out of the batches that come in later. */
const settle = (sql: Sql, bizId: number) => sql`
  WITH l AS (SELECT item_id, -qty_left AS q FROM stock_batches WHERE business_id = ${bizId} AND status = 'loose' AND qty_left < 0),
  b AS (SELECT b.id, b.item_id, b.qty_left, l.q, sum(b.qty_left) OVER (PARTITION BY b.item_id ORDER BY b.expires_at NULLS LAST, b.received_at, b.id) - b.qty_left AS before
        FROM stock_batches b JOIN l ON l.item_id = b.item_id WHERE b.status = 'open' AND b.qty_left > 0),
  a AS (SELECT id, item_id, least(qty_left, q - before) AS q FROM b WHERE before < q),
  u AS (UPDATE stock_batches s SET qty_left = s.qty_left - a.q, status = CASE WHEN s.qty_left <= a.q THEN 'used' ELSE 'open' END FROM a WHERE s.id = a.id)
  UPDATE stock_batches s SET qty_left = s.qty_left + x.q FROM (SELECT item_id, sum(q) AS q FROM a GROUP BY 1) x WHERE s.item_id = x.item_id AND s.status = 'loose'`;

/** Closes batches past their expiry and logs what was left as waste. bizId null = every business. */
const sweep = (sql: Sql, bizId: number | null) => sql`
  WITH x AS (SELECT b.id, b.business_id, b.item_id, b.qty_left AS q, coalesce(nullif(b.unit_cost, 0), i.cost) AS c, greatest(b.expires_at, b.received_at) AS at
             FROM stock_batches b JOIN inventory_items i ON i.id = b.item_id AND i.active
             WHERE b.status = 'open' AND b.expires_at <= now() AND (${bizId}::bigint IS NULL OR b.business_id = ${bizId}::bigint) FOR UPDATE OF b),
  u AS (UPDATE stock_batches s SET qty_left = 0, status = 'expired' FROM x WHERE s.id = x.id)
  INSERT INTO stock_moves (business_id, item_id, batch_id, kind, qty, cost, reason, created_at)
  SELECT business_id, item_id, id, 'waste', -q, -q * c, 'Expired', at FROM x WHERE q > 0`;

type TakeMeta = { kind: "sale" | "waste" | "count"; reason?: string; ref?: string; billId?: number; userId?: number | null; batchId?: number };
/** Takes stock out, the batch that expires first going first. `need` gives (item_id, q). Anything beyond the stock goes below zero. */
const take = (sql: Sql, bizId: number, need: Frag, m: TakeMeta) => sql`
  WITH need AS (SELECT item_id, q FROM (${need}) z WHERE q > 0),
  b AS (SELECT b.id, b.item_id, b.qty_left, b.unit_cost, need.q,
               sum(b.qty_left) OVER (PARTITION BY b.item_id ORDER BY b.expires_at NULLS LAST, b.received_at, b.id) - b.qty_left AS before
        FROM stock_batches b JOIN need ON need.item_id = b.item_id
        WHERE b.business_id = ${bizId} AND b.status IN ('open', 'loose') AND b.qty_left > 0 AND (${m.batchId ?? null}::bigint IS NULL OR b.id = ${m.batchId ?? null}::bigint)),
  a AS (SELECT id, item_id, least(qty_left, q - before) AS q, unit_cost FROM b WHERE before < q),
  parts AS (SELECT id, item_id, q, unit_cost FROM a
    UNION ALL SELECT l.id, need.item_id, need.q - coalesce((SELECT sum(a.q) FROM a WHERE a.item_id = need.item_id), 0), 0
              FROM need JOIN stock_batches l ON l.item_id = need.item_id AND l.status = 'loose' AND l.business_id = ${bizId}),
  u AS (UPDATE stock_batches s SET qty_left = s.qty_left - t.q, status = CASE WHEN s.status = 'open' AND s.qty_left <= t.q THEN 'used' ELSE s.status END
        FROM (SELECT id, sum(q) AS q FROM parts WHERE q > 0 GROUP BY 1) t WHERE s.id = t.id)
  INSERT INTO stock_moves (business_id, item_id, batch_id, kind, qty, cost, reason, ref, bill_id, created_by)
  SELECT ${bizId}, p.item_id, p.id, ${m.kind}, -p.q, -p.q * coalesce(nullif(p.unit_cost, 0), i.cost), ${m.reason ?? ""}, ${m.ref ?? null}::uuid, ${m.billId ?? null}::bigint, ${m.userId ?? null}::bigint
  FROM parts p JOIN inventory_items i ON i.id = p.item_id WHERE p.q > 0`;

// ===== POS bills =====
/** What a bill should have used (its dishes × recipes; nothing when cancelled) minus what it has already used. */
const billDiff = (sql: Sql, bizId: number, billId: number, sign: 1 | -1) => sql`
  SELECT i.id AS item_id, ${sign}::int * (coalesce(t.q, 0) - coalesce(d.q, 0)) AS q
  FROM (SELECT r.item_id, round(sum(bi.qty * r.qty), 3) AS q
        FROM bills b JOIN bill_items bi ON bi.bill_id = b.id JOIN recipe_lines r ON r.menu_item_id = bi.item_id
        JOIN inventory_items ii ON ii.id = r.item_id AND ii.started_at <= b.created_at
        WHERE b.id = ${billId} AND b.business_id = ${bizId} AND b.status = 'paid' GROUP BY 1) t
  FULL JOIN (SELECT item_id, -sum(qty) AS q FROM stock_moves WHERE bill_id = ${billId} AND business_id = ${bizId} GROUP BY 1) d ON d.item_id = t.item_id
  JOIN inventory_items i ON i.id = coalesce(t.item_id, d.item_id) AND i.active`;

/** Puts stock a bill no longer needs back into the batches it came from, the latest expiry first. */
const giveBack = (sql: Sql, bizId: number, billId: number, userId: number | null) => sql`
  WITH need AS (SELECT item_id, q FROM (${billDiff(sql, bizId, billId, -1)}) z WHERE q > 0),
  m AS (SELECT item_id, batch_id, -sum(qty) AS used, -sum(cost) AS c FROM stock_moves WHERE bill_id = ${billId} AND business_id = ${bizId} GROUP BY 1, 2 HAVING sum(qty) < 0),
  b AS (SELECT m.*, need.q, sum(m.used) OVER (PARTITION BY m.item_id ORDER BY (s.status = 'loose') DESC, s.expires_at DESC NULLS FIRST, s.id DESC) - m.used AS before
        FROM m JOIN need ON need.item_id = m.item_id JOIN stock_batches s ON s.id = m.batch_id),
  a AS (SELECT item_id, batch_id, least(used, q - before) AS q, used, c FROM b WHERE before < q),
  u AS (UPDATE stock_batches s SET qty_left = s.qty_left + a.q, status = CASE WHEN s.status = 'loose' THEN 'loose' ELSE 'open' END FROM a WHERE s.id = a.batch_id)
  INSERT INTO stock_moves (business_id, item_id, batch_id, kind, qty, cost, reason, bill_id, created_by)
  SELECT ${bizId}, item_id, batch_id, 'sale', q, c * q / used, 'Bill changed or cancelled', ${billId}, ${userId}::bigint FROM a`;

/**
 * Makes stock match a bill after it is saved, edited or cancelled. Safe to run more than once for the same bill.
 * Never throws: a bill must always go through, with or without recipes, stock or even the inventory tables.
 */
export async function syncBillStock(bizId: number, billId: number, userId: number | null = null) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const sql = requireSql();
      const [used] = await sql`SELECT 1 FROM recipe_lines WHERE business_id = ${bizId} UNION ALL SELECT 1 FROM stock_moves WHERE bill_id = ${billId} LIMIT 1`;
      if (!used) return;
      await run(bizId, (s) => [giveBack(s, bizId, billId, userId), sweep(s, bizId), take(s, bizId, billDiff(s, bizId, billId, 1), { kind: "sale", billId, userId })]);
      return;
    } catch (e) {
      const missing = (e as { code?: string }).code === "42P01"; // tables not added to this database yet
      if (missing || attempt === 2) { if (!missing) console.error(`[inventory] bill ${billId}`, (e as Error)?.message); return; }
    }
  }
}

// ===== Changes made on the Inventory page =====
export type NewItem = { name: string; code: string; group: string; photo: string; unit: Unit; low: number; life: number | null; qty: number; cost: number };
export async function addItem(bizId: number, userId: number, i: NewItem) {
  const sql = requireSql();
  const [row] = await sql`WITH i AS (INSERT INTO inventory_items (business_id, name, code, item_group, photo, unit, low_level, shelf_life_hours, cost)
      VALUES (${bizId}, ${i.name}, ${i.code}, ${i.group}, ${i.photo}, ${i.unit}, ${i.low}, ${i.life}, ${i.cost}) RETURNING id),
    l AS (INSERT INTO stock_batches (business_id, item_id, status) SELECT ${bizId}, id, 'loose' FROM i)
    SELECT id FROM i`;
  if (i.qty > 0) await saveCount(bizId, userId, [{ item_id: Number(row.id), counted: i.qty }]);
  return Number(row.id);
}

export type PurchaseLine = { item_id: number; qty: number; total: number; life: number | null };
export type Purchase = { supplier: string; bill_no: string; date: string; received: Date; lines: PurchaseLine[]; expense: string | null };
export async function savePurchase(bizId: number, userId: number, p: Purchase) {
  const total = Math.round(p.lines.reduce((s, l) => s + l.total, 0) * 100) / 100;
  const lines = p.lines.map((l) => ({ item_id: l.item_id, qty: l.qty, cost: l.total / l.qty, total: l.total, exp: l.life == null ? null : new Date(p.received.getTime() + l.life * HOUR).toISOString() }));
  await run(bizId, (sql) => [sql`
    WITH e AS (INSERT INTO expenses (business_id, date, category, vendor, amount, payment_mode, note)
               SELECT ${bizId}, ${p.date}::date, 'Stock & supplies', ${p.supplier}, ${total}::numeric, ${p.expense ?? "cash"}, ${p.bill_no ? `Stock purchase, bill ${p.bill_no}` : "Stock purchase"}
               WHERE ${p.expense !== null}::boolean AND ${total}::numeric > 0 RETURNING id),
    p AS (INSERT INTO stock_purchases (business_id, supplier, bill_no, purchased_on, total, expense_id, created_by)
          VALUES (${bizId}, ${p.supplier}, ${p.bill_no}, ${p.date}::date, ${total}, (SELECT id FROM e), ${userId}) RETURNING id),
    l AS (SELECT x.* FROM jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) AS x(item_id bigint, qty numeric, cost numeric, total numeric, exp timestamptz)
          JOIN inventory_items i ON i.id = x.item_id AND i.business_id = ${bizId} AND i.active),
    b AS (INSERT INTO stock_batches (business_id, item_id, purchase_id, qty, qty_left, unit_cost, received_at, expires_at)
          SELECT ${bizId}, l.item_id, p.id, l.qty, l.qty, l.cost, ${p.received.toISOString()}::timestamptz, l.exp FROM l, p RETURNING id, item_id, qty, unit_cost),
    i AS (UPDATE inventory_items i SET started_at = coalesce(i.started_at, now()), cost = CASE WHEN b.unit_cost > 0 THEN b.unit_cost ELSE i.cost END FROM b WHERE i.id = b.item_id)
    INSERT INTO stock_moves (business_id, item_id, batch_id, kind, qty, cost, created_by)
    SELECT ${bizId}, item_id, id, 'purchase', qty, qty * unit_cost, ${userId} FROM b`]);
}

/** Takes back a purchase entered by mistake. Only possible while nothing from it has been used. */
export async function cancelPurchase(bizId: number, userId: number, id: number) {
  const out = await run(bizId, (sql) => [sql`
    WITH p AS (UPDATE stock_purchases SET status = 'cancelled' WHERE id = ${id} AND business_id = ${bizId} AND status = 'saved'
                 AND NOT EXISTS (SELECT 1 FROM stock_batches WHERE purchase_id = ${id} AND (status <> 'open' OR qty_left <> qty)) RETURNING id, expense_id),
    b AS (SELECT s.id, s.item_id, s.qty, s.unit_cost FROM stock_batches s JOIN p ON p.id = s.purchase_id),
    u AS (UPDATE stock_batches s SET qty_left = 0, status = 'void' FROM b WHERE s.id = b.id),
    e AS (DELETE FROM expenses x USING p WHERE x.id = p.expense_id AND x.business_id = ${bizId}),
    m AS (INSERT INTO stock_moves (business_id, item_id, batch_id, kind, qty, cost, reason, created_by)
          SELECT ${bizId}, item_id, id, 'purchase', -qty, -qty * unit_cost, 'Purchase removed', ${userId} FROM b)
    SELECT id FROM p`]);
  return (out[1] as unknown[]).length > 0;
}

export const logWaste = (bizId: number, userId: number, itemId: number, qty: number, reason: string) =>
  run(bizId, (sql) => [sweep(sql, bizId), take(sql, bizId, sql`SELECT ${itemId}::bigint AS item_id, ${qty}::numeric AS q`, { kind: "waste", reason, ref: crypto.randomUUID(), userId })]);

/** Closes one batch: thrown away (waste) or already used up (a stock correction). */
export const closeBatch = (bizId: number, userId: number, batchId: number, waste: boolean) =>
  run(bizId, (sql) => [sweep(sql, bizId), take(sql, bizId, sql`SELECT item_id, qty_left AS q FROM stock_batches WHERE id = ${batchId} AND business_id = ${bizId} AND status = 'open'`,
    { kind: waste ? "waste" : "count", reason: waste ? "Spoiled" : "Used up", ref: waste ? crypto.randomUUID() : undefined, userId, batchId })]);

/** Takes back a waste entry typed by mistake. The opposite rows get the same date, so that day's totals become right again. */
export const undoWaste = (bizId: number, userId: number, ref: string) => run(bizId, (sql) => [sql`
  WITH m AS (SELECT item_id, batch_id, reason, min(created_at) AS at, sum(qty) AS q, sum(cost) AS c FROM stock_moves
             WHERE business_id = ${bizId} AND ref = ${ref}::uuid AND kind = 'waste' AND batch_id IS NOT NULL GROUP BY 1, 2, 3 HAVING sum(qty) < 0),
  u AS (UPDATE stock_batches s SET qty_left = s.qty_left - m.q, status = CASE WHEN s.status = 'loose' THEN 'loose' ELSE 'open' END FROM m WHERE s.id = m.batch_id)
  INSERT INTO stock_moves (business_id, item_id, batch_id, kind, qty, cost, reason, ref, created_by, created_at)
  SELECT ${bizId}, item_id, batch_id, 'waste', -q, -c, reason, ${ref}::uuid, ${userId}, at FROM m`]);

export type Counted = { item_id: number; counted: number };
/** Sets stock to what is really on the shelf. The first count of an item is its opening stock. */
export async function saveCount(bizId: number, userId: number, list: Counted[]) {
  const json = JSON.stringify(list);
  const diff = (sql: Sql, sign: 1 | -1) => sql`
    SELECT i.id AS item_id, ${sign}::int * (x.counted - coalesce((SELECT sum(b.qty_left) FROM stock_batches b WHERE b.item_id = i.id AND b.status IN ('open', 'loose')), 0)) AS q
    FROM jsonb_to_recordset(${json}::jsonb) AS x(item_id bigint, counted numeric) JOIN inventory_items i ON i.id = x.item_id AND i.business_id = ${bizId} AND i.active`;
  await run(bizId, (sql) => [
    sweep(sql, bizId),
    take(sql, bizId, diff(sql, -1), { kind: "count", reason: "Stock count", userId }),
    sql`WITH d AS (SELECT z.item_id, z.q, i.cost, i.shelf_life_hours AS life, i.started_at FROM (${diff(sql, 1)}) z JOIN inventory_items i ON i.id = z.item_id WHERE z.q > 0),
        b AS (INSERT INTO stock_batches (business_id, item_id, qty, qty_left, unit_cost, expires_at)
              SELECT ${bizId}, item_id, q, q, cost, now() + make_interval(hours => life) FROM d RETURNING id, item_id, qty, unit_cost)
        INSERT INTO stock_moves (business_id, item_id, batch_id, kind, qty, cost, reason, created_by)
        SELECT ${bizId}, b.item_id, b.id, CASE WHEN d.started_at IS NULL THEN 'opening' ELSE 'count' END, b.qty, b.qty * b.unit_cost,
               CASE WHEN d.started_at IS NULL THEN '' ELSE 'Stock count' END, ${userId} FROM b JOIN d ON d.item_id = b.item_id`,
    sql`UPDATE inventory_items i SET started_at = coalesce(i.started_at, now()), counted_at = now()
        FROM jsonb_to_recordset(${json}::jsonb) AS x(item_id bigint) WHERE i.id = x.item_id AND i.business_id = ${bizId}`,
  ]);
}

/** Moves expired stock to wastage now. Runs when the pages open; the daily job covers the days nobody opens them. */
export const closeExpired = (bizId: number) => run(bizId, () => []);
export async function closeExpiredEverywhere() {
  const sql = requireSql();
  const rows = await sql`SELECT DISTINCT business_id FROM stock_batches WHERE status = 'open' AND expires_at <= now()`;
  for (const r of rows) await closeExpired(Number(r.business_id)).catch((e) => console.error("[inventory] expiry", r.business_id, (e as Error).message));
  return rows.length;
}

// ===== Reading =====
export type Item = {
  id: number; name: string; code: string; group: string; unit: Unit; low: number; life: number | null; cost: number; started: boolean; counted: Date | null;
  stock: number; value: number; nextExpiry: Date | null; dishes: number;
};
export async function listItems(bizId: number): Promise<Item[]> {
  const rows = await requireSql()`
    SELECT i.id, i.name, i.code, i.item_group, i.unit, i.low_level, i.shelf_life_hours, i.cost, i.started_at, i.counted_at, coalesce(b.q, 0) AS stock, coalesce(b.v, 0) AS value, b.next,
           (SELECT count(*) FROM recipe_lines r WHERE r.item_id = i.id)::int AS dishes
    FROM inventory_items i LEFT JOIN (
      SELECT b.item_id, sum(b.qty_left) AS q, sum(greatest(b.qty_left, 0) * coalesce(nullif(b.unit_cost, 0), x.cost)) AS v, min(b.expires_at) FILTER (WHERE b.qty_left > 0) AS next
      FROM stock_batches b JOIN inventory_items x ON x.id = b.item_id WHERE b.business_id = ${bizId} AND b.status IN ('open', 'loose') GROUP BY 1) b ON b.item_id = i.id
    WHERE i.business_id = ${bizId} AND i.active ORDER BY lower(i.name)`;
  return rows.map((r) => ({ id: Number(r.id), name: String(r.name), code: String(r.code), group: String(r.item_group), unit: r.unit as Unit, low: n(r.low_level), life: r.shelf_life_hours == null ? null : Number(r.shelf_life_hours), cost: n(r.cost),
    started: !!r.started_at, counted: r.counted_at ? new Date(r.counted_at) : null, stock: n(r.stock), value: n(r.value), nextExpiry: r.next ? new Date(r.next) : null, dishes: Number(r.dishes) }));
}

/** Photos and last purchase dates, kept apart from listItems because only the Inventory page needs them. */
export async function itemExtras(bizId: number) {
  const rows = await requireSql()`
    SELECT i.id, i.photo, (SELECT to_char(max(p.purchased_on), 'YYYY-MM-DD') FROM stock_batches b JOIN stock_purchases p ON p.id = b.purchase_id AND p.status = 'saved' WHERE b.item_id = i.id) AS bought
    FROM inventory_items i WHERE i.business_id = ${bizId} AND i.active`;
  return new Map(rows.map((r) => [Number(r.id), { photo: String(r.photo), bought: r.bought ? String(r.bought) : "" }]));
}

export type Status = { key: "new" | "short" | "out" | "low" | "soon" | "ok"; label: string; tone: string };
export function itemStatus(i: Item): Status {
  if (!i.started) return { key: "new", label: "Add stock", tone: "n" };
  if (i.stock < 0) return { key: "short", label: "Count needed", tone: "r" };
  if (i.stock === 0) return { key: "out", label: "Out", tone: "r" };
  if (i.low > 0 && i.stock <= i.low) return { key: "low", label: "Low", tone: "" };
  if (i.nextExpiry && i.nextExpiry.getTime() - Date.now() < 24 * HOUR) return { key: "soon", label: "Expiring", tone: "" };
  return { key: "ok", label: "OK", tone: "g" };
}

export type Batch = { id: number; name: string; unit: Unit; left: number; value: number; received: Date; expires: Date; supplier: string };
export async function expiringBatches(bizId: number, withinHours?: number): Promise<Batch[]> {
  const rows = await requireSql()`
    SELECT b.id, i.name, i.unit, b.qty_left, b.qty_left * coalesce(nullif(b.unit_cost, 0), i.cost) AS value, b.received_at, b.expires_at, coalesce(p.supplier, '') AS supplier
    FROM stock_batches b JOIN inventory_items i ON i.id = b.item_id AND i.active LEFT JOIN stock_purchases p ON p.id = b.purchase_id
    WHERE b.business_id = ${bizId} AND b.status = 'open' AND b.qty_left > 0 AND b.expires_at > now()
      AND (${withinHours ?? null}::int IS NULL OR b.expires_at < now() + make_interval(hours => ${withinHours ?? null}::int))
    ORDER BY b.expires_at, b.id LIMIT 300`;
  return rows.map((r) => ({ id: Number(r.id), name: String(r.name), unit: r.unit as Unit, left: n(r.qty_left), value: n(r.value), received: new Date(r.received_at), expires: new Date(r.expires_at), supplier: String(r.supplier) }));
}

/** For the Alerts page. Gives nothing rather than breaking the page when inventory isn't set up. */
export async function inventoryAlerts(bizId: number) {
  try {
    const sql = requireSql();
    const [any] = await sql`SELECT 1 FROM inventory_items WHERE business_id = ${bizId} AND active LIMIT 1`;
    if (!any) return null;
    await closeExpired(bizId);
    const [items, soon, [gone]] = await Promise.all([listItems(bizId), expiringBatches(bizId, 24),
      sql`SELECT coalesce(-sum(m.cost), 0) AS value, coalesce(string_agg(DISTINCT i.name, ', '), '') AS names, count(*)::int AS n FROM stock_moves m JOIN inventory_items i ON i.id = m.item_id
          WHERE m.business_id = ${bizId} AND m.kind = 'waste' AND m.reason = 'Expired' AND m.ref IS NULL AND m.created_at > now() - interval '24 hours'`]);
    return { low: items.filter((i) => ["short", "out", "low"].includes(itemStatus(i).key)), soon, expired: { value: n(gone.value), names: String(gone.names), count: Number(gone.n) } };
  } catch (e) {
    if ((e as { code?: string }).code !== "42P01") console.error("[inventory] alerts", (e as Error)?.message);
    return null;
  }
}
