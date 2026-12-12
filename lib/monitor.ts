import { requireSql } from "@/lib/db";

// Data monitoring for the BizGlobal team: how every business is using BizGlobal, and which ones need a call.
// All "today" / "day" maths uses India time.

export type Health = "risk" | "watch" | "healthy" | "new";
export type Alert = { tone: "r" | "o" | "b"; text: string };

export type BizRow = {
  id: number; name: string; city: string; phone: string; created_at: Date; age_days: number;
  bills_today: number; revenue_today: number; bills_7: number; bills_prev7: number; bills_30: number; revenue_30: number;
  visits_30: number; orders_30: number; qr_orders_30: number; customers: number;
  low_ratings_7: number; wa_failed_24h: number; wa_sent_30: number;
  last_bill: Date | null; last_login: Date | null; last_active: Date | null;
  uses: Record<UsageKey, boolean>;
  health: Health; alerts: Alert[];
};

export const USAGE = [
  { key: "pos", label: "POS & billing" },
  { key: "orders", label: "Orders / KOT" },
  { key: "qr", label: "QR menu ordering" },
  { key: "customers", label: "Customers & visits" },
  { key: "reviews", label: "Reviews & feedback" },
  { key: "offers", label: "Offers & coupons" },
  { key: "loyalty", label: "Loyalty" },
  { key: "staff", label: "Staff & attendance" },
  { key: "accounts", label: "Accounts & expenses" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "google", label: "Google reviews" },
  { key: "seo", label: "Keywords & SEO" },
] as const;
export type UsageKey = (typeof USAGE)[number]["key"];

export const HEALTH_LABEL: Record<Health, string> = { risk: "At risk", watch: "Watch", healthy: "Healthy", new: "New" };
export const HEALTH_TONE: Record<Health, string> = { risk: "r", watch: "o", healthy: "g", new: "b" };

const n = (v: unknown) => Number(v ?? 0);
const daysSince = (d: Date | null) => (d ? Math.floor((Date.now() - d.getTime()) / 86400e3) : null);

/**
 * Every business with its live numbers, usage flags, alerts and health. One round trip.
 * Pass a team member id to get only the businesses they manage or sold (roles with "own only" access).
 */
export async function businessMetrics(ownerId: number | null = null): Promise<BizRow[]> {
  const sql = requireSql();
  const rows = (await sql`
    WITH t AS (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date AS today)
    SELECT b.id, b.name, b.city, b.phone, b.created_at,
           (t.today - (b.created_at AT TIME ZONE 'Asia/Kolkata')::date)::int AS age_days,
           bl.*, v.*, o.*, c.*, f.*, w.*, u.*, x.*
    FROM businesses b CROSS JOIN t
    LEFT JOIN LATERAL (
      SELECT count(*) FILTER (WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = t.today)::int AS bills_today,
             coalesce(sum(total) FILTER (WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = t.today), 0)::float AS revenue_today,
             count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS bills_7,
             count(*) FILTER (WHERE created_at <= now() - interval '7 days' AND created_at > now() - interval '14 days')::int AS bills_prev7,
             count(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS bills_30,
             coalesce(sum(total) FILTER (WHERE created_at > now() - interval '30 days'), 0)::float AS revenue_30,
             max(created_at) AS last_bill
      FROM bills WHERE business_id = b.id AND status = 'paid' AND created_at > now() - interval '60 days'
    ) bl ON true
    LEFT JOIN LATERAL (SELECT count(*)::int AS visits_30, max(created_at) AS last_visit FROM visits WHERE business_id = b.id AND created_at > now() - interval '30 days') v ON true
    LEFT JOIN LATERAL (
      SELECT count(*)::int AS orders_30, count(*) FILTER (WHERE source = 'qr')::int AS qr_orders_30
      FROM orders WHERE business_id = b.id AND created_at > now() - interval '30 days'
    ) o ON true
    LEFT JOIN LATERAL (SELECT count(*)::int AS customers FROM customers WHERE business_id = b.id) c ON true
    LEFT JOIN LATERAL (
      SELECT count(*) FILTER (WHERE rating <= 3 AND NOT resolved AND created_at > now() - interval '7 days')::int AS low_ratings_7,
             count(*)::int AS feedback_30
      FROM feedback WHERE business_id = b.id AND created_at > now() - interval '30 days'
    ) f ON true
    LEFT JOIN LATERAL (
      SELECT count(*) FILTER (WHERE status = 'failed' AND created_at > now() - interval '24 hours')::int AS wa_failed_24h,
             count(*) FILTER (WHERE status <> 'failed')::int AS wa_sent_30
      FROM wa_messages WHERE business_id = b.id AND created_at > now() - interval '30 days'
    ) w ON true
    LEFT JOIN LATERAL (SELECT max(last_login_at) AS last_login FROM users WHERE business_id = b.id AND kind = 'business') u ON true
    LEFT JOIN LATERAL (
      SELECT EXISTS (SELECT 1 FROM coupons WHERE business_id = b.id AND active) AS has_offers,
             coalesce(b.loyalty_active, b.stamps_needed > 0) AS has_loyalty,
             EXISTS (SELECT 1 FROM attendance WHERE business_id = b.id AND date > current_date - 30) AS has_staff,
             EXISTS (SELECT 1 FROM expenses WHERE business_id = b.id AND date > current_date - 30) AS has_accounts,
             EXISTS (SELECT 1 FROM google_reviews WHERE business_id = b.id) AS has_google,
             EXISTS (SELECT 1 FROM seo_content WHERE business_id = b.id) AS has_seo
    ) x ON true
    WHERE ${ownerId}::bigint IS NULL OR b.account_manager_id = ${ownerId} OR b.sold_by = ${ownerId}
    ORDER BY b.name`) as Record<string, unknown>[];

  return rows.map((r) => {
    const row = {
      id: n(r.id), name: String(r.name), city: String(r.city || ""), phone: String(r.phone || ""),
      created_at: r.created_at as Date, age_days: n(r.age_days),
      bills_today: n(r.bills_today), revenue_today: n(r.revenue_today), bills_7: n(r.bills_7), bills_prev7: n(r.bills_prev7),
      bills_30: n(r.bills_30), revenue_30: n(r.revenue_30), visits_30: n(r.visits_30), orders_30: n(r.orders_30),
      qr_orders_30: n(r.qr_orders_30), customers: n(r.customers), low_ratings_7: n(r.low_ratings_7),
      wa_failed_24h: n(r.wa_failed_24h), wa_sent_30: n(r.wa_sent_30),
      last_bill: (r.last_bill as Date) || null, last_login: (r.last_login as Date) || null,
      last_active: latest(r.last_bill as Date, r.last_visit as Date, r.last_login as Date),
      uses: {
        pos: n(r.bills_30) > 0, orders: n(r.orders_30) > 0, qr: n(r.qr_orders_30) > 0,
        customers: n(r.visits_30) > 0, reviews: n(r.feedback_30) > 0, offers: Boolean(r.has_offers), loyalty: Boolean(r.has_loyalty),
        staff: Boolean(r.has_staff), accounts: Boolean(r.has_accounts), whatsapp: n(r.wa_sent_30) > 0,
        google: Boolean(r.has_google), seo: Boolean(r.has_seo),
      },
      health: "healthy" as Health, alerts: [] as Alert[],
    };
    const { health, alerts } = rate(row);
    return { ...row, health, alerts };
  });
}

function latest(...ds: (Date | null | undefined)[]) {
  const t = ds.filter((d): d is Date => d instanceof Date).map((d) => d.getTime());
  return t.length ? new Date(Math.max(...t)) : null;
}

/** The alert rules. Red = call them today, orange = keep an eye on it, blue = information. */
export function rate(b: Omit<BizRow, "health" | "alerts">): { health: Health; alerts: Alert[] } {
  const alerts: Alert[] = [];
  const quiet = daysSince(b.last_bill);
  if (b.bills_30 >= 5 && quiet !== null && quiet >= 3) alerts.push({ tone: quiet > 7 ? "r" : "o", text: `No bills for ${quiet} days` });
  if (b.bills_prev7 >= 14 && b.bills_7 > 0 && b.bills_7 <= b.bills_prev7 / 2) alerts.push({ tone: "o", text: `Bills down ${Math.round(100 - (b.bills_7 / b.bills_prev7) * 100)}% vs last week` });
  const away = daysSince(b.last_login);
  if (b.age_days > 3) {
    if (away === null) alerts.push({ tone: "o", text: "Owner has never signed in" });
    else if (away >= 7) alerts.push({ tone: away >= 21 ? "r" : "o", text: `Owner not signed in for ${away} days` });
  }
  if (b.wa_failed_24h >= 3) alerts.push({ tone: "r", text: `${b.wa_failed_24h} WhatsApp messages failed today` });
  if (b.low_ratings_7 >= 2) alerts.push({ tone: "o", text: `${b.low_ratings_7} low ratings not handled this week` });
  if (b.age_days > 3 && b.bills_30 === 0 && b.visits_30 === 0) alerts.push({ tone: b.age_days > 14 ? "r" : "o", text: "Signed up but not using billing or visits yet" });
  if (b.age_days <= 7) alerts.push({ tone: "b", text: `Joined ${b.age_days === 0 ? "today" : `${b.age_days} day${b.age_days === 1 ? "" : "s"} ago`}` });

  const health: Health = alerts.some((a) => a.tone === "r") ? "risk"
    : alerts.some((a) => a.tone === "o") ? "watch"
    : b.age_days <= 7 ? "new" : "healthy";
  return { health, alerts };
}

/** Platform totals and the 30-day bills series for the dashboard. One round trip. */
export async function platformSummary() {
  const sql = requireSql();
  const [[t], days] = await Promise.all([
    sql`WITH t AS (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date AS today)
        SELECT (SELECT count(*) FROM businesses)::int AS businesses,
               (SELECT count(*) FROM businesses WHERE created_at > now() - interval '7 days')::int AS new_7,
               (SELECT count(DISTINCT business_id) FROM bills WHERE status = 'paid' AND created_at > now() - interval '7 days')::int AS billing_7,
               (SELECT count(*) FROM bills, t WHERE status = 'paid' AND created_at > now() - interval '2 days' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = t.today)::int AS bills_today,
               (SELECT coalesce(sum(total), 0) FROM bills, t WHERE status = 'paid' AND created_at > now() - interval '2 days' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = t.today)::float AS revenue_today,
               (SELECT count(*) FROM customers)::int AS customers,
               (SELECT count(*) FROM leads WHERE stage IN ('new', 'contacted', 'demo', 'proposal'))::int AS leads,
               (SELECT count(*) FROM leads WHERE stage = 'new' AND assigned_to IS NULL)::int AS demos`,
    sql`WITH t AS (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date AS today)
        SELECT d::date AS day, to_char(d, 'DD Mon') AS label,
               coalesce((SELECT count(*) FROM bills WHERE status = 'paid' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = d::date), 0)::int AS bills,
               coalesce((SELECT sum(total) FROM bills WHERE status = 'paid' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = d::date), 0)::float AS revenue
        FROM t, generate_series(t.today - 29, t.today, interval '1 day') d ORDER BY d`,
  ]);
  return { totals: t as Record<string, number>, days: days as { day: string; label: string; bills: number; revenue: number }[] };
}

/** One business's last 30 days, day by day (live). */
export async function businessDays(id: number) {
  const sql = requireSql();
  return (await sql`
    WITH t AS (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date AS today)
    SELECT to_char(d, 'DD Mon') AS label,
           (SELECT count(*) FROM bills WHERE business_id = ${id} AND status = 'paid' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = d::date)::int AS bills,
           (SELECT coalesce(sum(total), 0) FROM bills WHERE business_id = ${id} AND status = 'paid' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = d::date)::float AS revenue
    FROM t, generate_series(t.today - 29, t.today, interval '1 day') d ORDER BY d`) as { label: string; bills: number; revenue: number }[];
}

/** Writes business_daily_stats for one India-time day (default: yesterday). Safe to run again. */
export async function snapshotDay(day?: string) {
  const sql = requireSql();
  const rows = await sql`
    WITH d AS (SELECT coalesce(${day ?? null}::date, (now() AT TIME ZONE 'Asia/Kolkata')::date - 1) AS day),
    r AS (SELECT d.day, (d.day::timestamp AT TIME ZONE 'Asia/Kolkata') AS t0, ((d.day + 1)::timestamp AT TIME ZONE 'Asia/Kolkata') AS t1 FROM d)
    INSERT INTO business_daily_stats (business_id, day, bills, revenue, orders, qr_orders, visits, new_customers, feedback, low_ratings, wa_sent, wa_failed, active)
    SELECT b.id, r.day, s.bills, s.revenue, s.orders, s.qr_orders, s.visits, s.new_customers, s.feedback, s.low_ratings, s.wa_sent, s.wa_failed,
           (s.bills + s.visits + s.orders) > 0 OR EXISTS (SELECT 1 FROM users WHERE business_id = b.id AND kind = 'business' AND last_login_at >= r.t0 AND last_login_at < r.t1)
    FROM businesses b CROSS JOIN r
    CROSS JOIN LATERAL (SELECT
      (SELECT count(*) FROM bills WHERE business_id = b.id AND status = 'paid' AND created_at >= r.t0 AND created_at < r.t1)::int AS bills,
      (SELECT coalesce(sum(total), 0) FROM bills WHERE business_id = b.id AND status = 'paid' AND created_at >= r.t0 AND created_at < r.t1) AS revenue,
      (SELECT count(*) FROM orders WHERE business_id = b.id AND created_at >= r.t0 AND created_at < r.t1)::int AS orders,
      (SELECT count(*) FROM orders WHERE business_id = b.id AND source = 'qr' AND created_at >= r.t0 AND created_at < r.t1)::int AS qr_orders,
      (SELECT count(*) FROM visits WHERE business_id = b.id AND created_at >= r.t0 AND created_at < r.t1)::int AS visits,
      (SELECT count(*) FROM customers WHERE business_id = b.id AND created_at >= r.t0 AND created_at < r.t1)::int AS new_customers,
      (SELECT count(*) FROM feedback WHERE business_id = b.id AND created_at >= r.t0 AND created_at < r.t1)::int AS feedback,
      (SELECT count(*) FROM feedback WHERE business_id = b.id AND rating <= 3 AND created_at >= r.t0 AND created_at < r.t1)::int AS low_ratings,
      (SELECT count(*) FROM wa_messages WHERE business_id = b.id AND status <> 'failed' AND created_at >= r.t0 AND created_at < r.t1)::int AS wa_sent,
      (SELECT count(*) FROM wa_messages WHERE business_id = b.id AND status = 'failed' AND created_at >= r.t0 AND created_at < r.t1)::int AS wa_failed
    ) s
    WHERE b.created_at < r.t1
    ON CONFLICT (business_id, day) DO UPDATE SET bills = EXCLUDED.bills, revenue = EXCLUDED.revenue, orders = EXCLUDED.orders,
      qr_orders = EXCLUDED.qr_orders, visits = EXCLUDED.visits, new_customers = EXCLUDED.new_customers, feedback = EXCLUDED.feedback,
      low_ratings = EXCLUDED.low_ratings, wa_sent = EXCLUDED.wa_sent, wa_failed = EXCLUDED.wa_failed, active = EXCLUDED.active, created_at = now()
    RETURNING business_id`;
  return rows.length;
}

/** "3 h ago", "2 days ago", "never". */
export function ago(d: Date | null) {
  if (!d) return "never";
  const m = Math.floor((Date.now() - d.getTime()) / 60000);
  if (m < 60) return m <= 1 ? "just now" : `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const dd = Math.floor(h / 24);
  return `${dd} day${dd === 1 ? "" : "s"} ago`;
}

export const HEALTH_ORDER: Record<Health, number> = { risk: 0, watch: 1, new: 2, healthy: 3 };
