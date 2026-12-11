import { cache } from "react";
import { redirect } from "next/navigation";
import { requireSql } from "./db";
import { sessionClaims, type User } from "./users";
import { isOn, type BizModule } from "./modules";

export type Business = {
  id: number; name: string; city: string; phone: string; google_review_url: string;
  stamps_needed: number; reward_text: string; reward_value: number;
  loyalty_active: boolean; loyalty_mode: string; stamp_min_bill: number; points_per_100: number | string; point_value: number | string; card_theme: string;
  birthday_coupon_id: number | null; winback_coupon_id: number | null; welcome_coupon_id: number | null;
  feedback_slug: string | null; setup_qr_printed: boolean; review_whatsapp?: string;
};

export type FullBusiness = Business & {
  address: string; category: string; description: string; gstin: string; gst_inclusive: boolean; new_orders: number;
  off_modules: string[]; // modules the BizGlobal team switched off for this business
};

/**
 * For pages under /app: the signed-in business user and their business, or redirect.
 * One database round trip (user + business + new-order count), shared by the layout and the page.
 */
export const requireBusiness = cache(async (): Promise<{ me: User; biz: FullBusiness }> => {
  const claims = await sessionClaims();
  if (!claims) redirect("/login");
  if (claims.kind !== "business") redirect("/account");
  const sql = requireSql();
  const [row] = await sql`
    SELECT u.id, u.kind, u.role, u.name, u.email, u.phone, u.business_id, b.name AS business_name,
           to_jsonb(b) AS biz,
           (SELECT count(*) FROM orders o WHERE o.business_id = b.id AND o.status = 'new')::int AS new_orders,
           (SELECT coalesce(array_agg(m.module), '{}') FROM business_modules m WHERE m.business_id = b.id AND NOT m.enabled) AS off_modules
    FROM users u JOIN businesses b ON b.id = u.business_id
    WHERE u.id = ${claims.uid} AND u.kind = 'business' AND u.active`;
  if (!row) redirect("/login");
  const { biz: b, new_orders, off_modules, ...me } = row as User & { biz: FullBusiness; new_orders: number; off_modules: string[] };
  const biz = { ...b, id: Number(b.id), new_orders: Number(new_orders || 0), off_modules: off_modules ?? [] } as FullBusiness;
  // The cookie's business id was used to start loading page data early; make sure it is still right.
  if (claims.bid && claims.bid !== biz.id) redirect("/api/auth/refresh");
  if (!biz.feedback_slug) biz.feedback_slug = await ensureSlug(biz);
  return { me: me as User, biz };
});

/**
 * The signed-in user's business id, read from the signed cookie without a database call,
 * so a page can run its queries at the same time as requireBusiness(). Always await
 * requireBusiness() alongside (it checks the user is still active and the id still matches).
 */
export const bizId = cache(async (): Promise<number> => {
  const claims = await sessionClaims();
  if (claims?.kind === "business" && claims.bid) return claims.bid;
  return (await requireBusiness()).biz.id;
});

async function ensureSlug(biz: Business) {
  const sql = requireSql();
  const base = biz.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "shop";
  const slug = `${base}-${biz.id}`;
  await sql`UPDATE businesses SET feedback_slug = ${slug} WHERE id = ${biz.id} AND feedback_slug IS NULL`;
  return slug;
}

export const inr = (n: number | string | null | undefined) => { const v = Number(n || 0); return `${v < 0 ? "−" : ""}₹${Math.abs(v).toLocaleString("en-IN")}`; };
export const fmtDate = (d: unknown) =>
  d instanceof Date ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : String(d ?? "");

/**
 * For API routes: the signed-in business user and their business, or null (no redirect). One round trip.
 * Pass module keys to also return null when the team has switched all of them off for this business.
 */
export async function apiBusiness(...modules: string[]): Promise<{ me: User; biz: FullBusiness } | null> {
  const claims = await sessionClaims();
  if (!claims || claims.kind !== "business") return null;
  const sql = requireSql();
  const [row] = await sql`
    SELECT u.id, u.kind, u.role, u.name, u.email, u.phone, u.business_id, b.name AS business_name, to_jsonb(b) AS biz,
           (SELECT coalesce(array_agg(m.module), '{}') FROM business_modules m WHERE m.business_id = b.id AND NOT m.enabled) AS off_modules
    FROM users u JOIN businesses b ON b.id = u.business_id
    WHERE u.id = ${claims.uid} AND u.kind = 'business' AND u.active`;
  if (!row) return null;
  const { biz, off_modules, ...me } = row as User & { biz: FullBusiness; off_modules: string[] };
  const off = off_modules ?? [];
  if (modules.length && modules.every((m) => off.includes(m))) return null;
  return { me: me as User, biz: { ...biz, id: Number(biz.id), new_orders: 0, off_modules: off } };
}

/** Today / this month in India time. */
export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
export const monthIST = () => todayIST().slice(0, 7);
export const daysInMonth = (m: string) => { const [y, mo] = m.split("-").map(Number); return new Date(y, mo, 0).getDate(); };
export const n = (v: unknown) => Number(v ?? 0) || 0;

/** For pages of a switchable module: redirect to the dashboard when the team switched it off for this business. */
export async function requireModule(key: BizModule) {
  const ctx = await requireBusiness();
  if (!isOn(ctx.biz.off_modules, key)) redirect(`/app?off=${key}`);
  return ctx;
}
