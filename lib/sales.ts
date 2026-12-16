import { requireSql } from "./db";
import { n, todayIST } from "./biz";

// Sales report: built only from paid POS bills. Days and hours are India time.
export const PERIODS = ["day", "week", "month"] as const;
export type Period = (typeof PERIODS)[number];
export type Dish = { key: string; name: string; category: string; qty: number; amount: number; onMenu: boolean;
  /** Today's cost to make one, from its recipe. null = no recipe, or an ingredient has no price. */
  cost: number | null; guess: boolean; price: number };
/** What a dish sold for, minus what it cost to make. null when the making cost isn't known. */
export const profitOf = (d: Dish) => (d.cost === null ? null : d.amount - d.cost * d.qty);
/** Average price it sold at, or the menu price when none were sold. */
export const sellingPrice = (d: Dish) => (d.qty > 0 ? d.amount / d.qty : d.price);
export const marginOf = (d: Dish) => { const p = sellingPrice(d); return d.cost === null || p <= 0 ? null : ((p - d.cost) / p) * 100; };
export function profitTotal(dishes: Dish[]) {
  const sold = dishes.filter((d) => d.qty > 0), known = sold.filter((d) => d.cost !== null);
  const amount = known.reduce((s, d) => s + d.amount, 0), cost = known.reduce((s, d) => s + d.cost! * d.qty, 0);
  return { amount, cost, profit: amount - cost, margin: amount > 0 ? ((amount - cost) / amount) * 100 : null, missing: sold.filter((d) => d.cost === null), guess: known.some((d) => d.guess) };
}

const DAY = 864e5;
const IST = 5.5 * 3600e3;
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, k: number) => iso(new Date(toDate(s).getTime() + k * DAY));
const addMonths = (s: string, k: number) => { const d = toDate(s); return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1))); };
/** Midnight in India at the start of a date, as an exact moment. */
const startOf = (s: string) => toDate(s).getTime() - IST;
const fmt = (s: string, o: Intl.DateTimeFormatOptions) => toDate(s).toLocaleDateString("en-IN", { ...o, timeZone: "UTC" });

export const hourLabel = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? "AM" : "PM"}`;
export const hourSpan = (from: number, to: number) => {
  const a = hourLabel(from), b = hourLabel(to);
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`;
};

/** Cleans up ?by= and ?d= from the address and works out the dates they cover (end is not included). */
export function salesRange(byIn?: string | null, dIn?: string | null) {
  const by: Period = (PERIODS as readonly string[]).includes(byIn || "") ? (byIn as Period) : "day";
  const today = todayIST();
  let d = /^20\d{2}-\d{2}-\d{2}$/.test(dIn || "") && !isNaN(toDate(dIn!).getTime()) ? iso(toDate(dIn!)) : today;
  if (d > today) d = today;
  let start = d, end = addDays(d, 1), prev = addDays(d, -1);
  if (by === "week") { start = addDays(d, -((toDate(d).getUTCDay() + 6) % 7)); end = addDays(start, 7); prev = addDays(start, -7); } // Monday to Sunday
  if (by === "month") { start = d.slice(0, 8) + "01"; end = addMonths(start, 1); prev = addMonths(start, -1); }
  const current = end > today;
  const label = by === "day" ? fmt(d, { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : by === "week" ? `${fmt(start, { day: "numeric", month: "short" })} – ${fmt(addDays(end, -1), { day: "numeric", month: "short", year: "numeric" })}`
    : fmt(start, { month: "long", year: "numeric" });
  return { by, d, start, end, prev, next: current ? null : end, current, label, today };
}
export type Range = ReturnType<typeof salesRange>;

/** Every dish with what it sold between two moments, including dishes on the menu that sold nothing. */
async function dishSales(bizId: number, from: string, to: string): Promise<Dish[]> {
  const rows = await requireSql()`
    WITH sold AS (
      SELECT bi.item_id, CASE WHEN bi.item_id IS NULL THEN lower(trim(bi.name)) END AS custom,
             max(bi.name) AS name, sum(bi.qty) AS qty, sum(bi.qty * bi.price) AS amount
      FROM bills b JOIN bill_items bi ON bi.bill_id = b.id
      WHERE b.business_id = ${bizId} AND b.status = 'paid' AND b.created_at >= ${from}::timestamptz AND b.created_at < ${to}::timestamptz
      GROUP BY 1, 2),
    menu AS (
      SELECT m.id, m.name, m.price, m.on_menu AND m.available AS live, c.name AS category
      FROM menu_items m LEFT JOIN menu_categories c ON c.id = m.category_id WHERE m.business_id = ${bizId}),
    made AS (
      SELECT r.menu_item_id, sum(r.qty * i.cost) AS cost, bool_and(i.cost > 0) AS priced,
             bool_or(NOT EXISTS (SELECT 1 FROM stock_batches b JOIN stock_purchases p ON p.id = b.purchase_id AND p.status = 'saved' WHERE b.item_id = i.id)) AS guess
      FROM recipe_lines r JOIN inventory_items i ON i.id = r.item_id AND i.active WHERE r.business_id = ${bizId} GROUP BY 1)
    SELECT coalesce('m' || m.id, 'i' || s.item_id, 'c' || s.custom) AS key, coalesce(m.name, s.name) AS name, coalesce(m.category, '') AS category,
           coalesce(s.qty, 0) AS qty, coalesce(s.amount, 0) AS amount, coalesce(m.live, false) AS live,
           CASE WHEN k.priced THEN k.cost END AS cost, coalesce(k.guess, false) AS guess, coalesce(m.price, 0) AS price
    FROM sold s FULL JOIN menu m ON m.id = s.item_id LEFT JOIN made k ON k.menu_item_id = m.id
    WHERE s.name IS NOT NULL OR m.live`;
  return rows.map((r) => ({ key: String(r.key), name: String(r.name), category: String(r.category), qty: n(r.qty), amount: n(r.amount), onMenu: !!r.live,
    cost: r.cost == null ? null : n(r.cost), guess: !!r.guess, price: n(r.price) }));
}

export async function salesReport(bizId: number, r: Range) {
  const sql = requireSql();
  const from = startOf(r.start), to = startOf(r.end), prevFrom = startOf(r.prev);
  // A period still running is compared with the same part of the one before it, not with the whole of it.
  const prevTo = r.current ? Math.min(from, prevFrom + (Date.now() - from)) : from;
  const t = (ms: number) => new Date(ms).toISOString();
  const [dishes, slots, [before]] = await Promise.all([
    dishSales(bizId, t(from), t(to)),
    sql`SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, extract(hour FROM created_at AT TIME ZONE 'Asia/Kolkata')::int AS hour,
               sum(total) AS sales, count(*)::int AS bills
        FROM bills WHERE business_id = ${bizId} AND status = 'paid' AND created_at >= ${t(from)}::timestamptz AND created_at < ${t(to)}::timestamptz GROUP BY 1, 2`,
    sql`SELECT coalesce(sum(total), 0) AS sales, count(*)::int AS bills
        FROM bills WHERE business_id = ${bizId} AND status = 'paid' AND created_at >= ${t(prevFrom)}::timestamptz AND created_at < ${t(prevTo)}::timestamptz`,
  ]);
  const total = (rows: Record<string, unknown>[]) => ({ sales: rows.reduce((s, x) => s + n(x.sales), 0), bills: rows.reduce((s, x) => s + n(x.bills), 0) });
  const { sales, bills } = total(slots);

  // Show at least 10 AM to 10 PM, and more if bills were made outside that.
  const used = slots.map((s) => Number(s.hour));
  const first = Math.min(10, ...used), last = Math.max(21, ...used);
  const hours = Array.from({ length: last - first + 1 }, (_, i) => ({ hour: first + i, ...total(slots.filter((s) => Number(s.hour) === first + i)) }));

  // Busy time: the best hour, plus the hours right next to it that sold at least half as much.
  let peak: { from: number; to: number; sales: number; bills: number } | null = null;
  if (sales > 0) {
    const top = hours.reduce((a, b) => (b.sales > a.sales ? b : a));
    let a = hours.indexOf(top), b = a;
    while (a > 0 && hours[a - 1].sales >= top.sales / 2) a--;
    while (b < hours.length - 1 && hours[b + 1].sales >= top.sales / 2) b++;
    peak = { from: hours[a].hour, to: hours[b].hour + 1, ...total(hours.slice(a, b + 1)) };
  }

  const days: { day: string; label: string; long: string; future: boolean; sales: number; bills: number }[] = [];
  if (r.by !== "day") for (let d = r.start; d < r.end; d = addDays(d, 1)) {
    days.push({ day: d, label: r.by === "week" ? fmt(d, { weekday: "short" }) : String(Number(d.slice(8))), long: fmt(d, { weekday: "short", day: "numeric", month: "short" }),
      future: d > r.today, ...total(slots.filter((s) => s.day === d)) });
  }
  return { sales, bills, before: { sales: n(before.sales), bills: n(before.bills) }, hours, peak, days, dishes };
}

export type SortBy = "qty" | "amount";
export const bestFirst = (dishes: Dish[], by: SortBy) =>
  [...dishes].sort((a, b) => b[by] - a[by] || b.amount - a.amount || b.qty - a.qty || a.name.localeCompare(b.name));
