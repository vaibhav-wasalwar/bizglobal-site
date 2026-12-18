import { LOCK_TEXT, planLock } from "./plan-lock";
import { cache } from "react";
import { redirect } from "next/navigation";
import { requireSql } from "./db";
import { sessionClaims, type User } from "./users";
import { isOn } from "./modules";
import { accessLabel, levelOf, readAccess, switchOf, type AccessKey } from "./access";
import { fail } from "./api";

export type Business = {
  id: number; name: string; city: string; phone: string; google_review_url: string;
  stamps_needed: number; reward_text: string; reward_value: number;
  loyalty_active: boolean; loyalty_mode: string; stamp_min_bill: number; points_per_100: number | string; point_value: number | string; card_theme: string;
  birthday_coupon_id: number | null; winback_coupon_id: number | null; welcome_coupon_id: number | null;
  feedback_slug: string | null; link_token?: string | null; setup_qr_printed: boolean; review_whatsapp?: string;
};

export type FullBusiness = Business & {
  status: string; trial_ends_on: string | null;
  address: string; category: string; description: string; gstin: string; gst_inclusive: boolean; new_orders: number;
  off_modules: string[]; // modules the BizGlobal team switched off for this business
};

type Saved = { staff_private: boolean; levels: unknown };

/**
 * The signed-in business user and their business, or redirect. Also opens when the trial is over or the account is paused,
 * so only the app frame, the plan page and Help use it. Everything else uses requireBusiness().
 * One database round trip (user + business + new-order count), shared by the layout and the page.
 */
export const openBusiness = cache(async (): Promise<{ me: User; biz: FullBusiness }> => {
  const claims = await sessionClaims();
  if (!claims) redirect("/login");
  if (claims.kind !== "business") redirect("/account");
  const sql = requireSql();
  const [row] = await sql`
    SELECT u.id, u.kind, u.role, u.name, u.email, u.phone, u.business_id, b.name AS business_name,
           u.staff_private, (SELECT jsonb_object_agg(x.module, x.level) FROM user_modules x WHERE x.user_id = u.id) AS levels,
           to_jsonb(b) AS biz,
           (SELECT count(*) FROM orders o WHERE o.business_id = b.id AND o.status = 'new')::int AS new_orders,
           (SELECT coalesce(array_agg(m.module), '{}') FROM business_modules m WHERE m.business_id = b.id AND NOT m.enabled) AS off_modules
    FROM users u JOIN businesses b ON b.id = u.business_id
    WHERE u.id = ${claims.uid} AND u.kind = 'business' AND u.active AND u.session_version = ${claims.sv ?? 1}`;
  if (!row) redirect("/login");
  const { biz: b, new_orders, off_modules, staff_private, levels, ...me } = row as User & Saved & { biz: FullBusiness; new_orders: number; off_modules: string[] };
  const biz = { ...b, id: Number(b.id), new_orders: Number(new_orders || 0), off_modules: off_modules ?? [] } as FullBusiness;
  // The cookie's business id was used to start loading page data early; make sure it is still right.
  if (claims.bid && claims.bid !== biz.id) redirect("/api/auth/refresh");
  if (!biz.feedback_slug) biz.feedback_slug = await ensureSlug(biz);
  return { me: { ...me, access: readAccess(levels, staff_private) } as User, biz };
});

/** For pages and actions under /app: the same, but goes to the plan page when the trial is over or the account is paused. */
export async function requireBusiness() {
  const ctx = await openBusiness();
  if (planLock(ctx.biz)) redirect("/app/plan");
  return ctx;
}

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

type Ctx = { me: User; biz: FullBusiness };
/**
 * For API routes: the signed-in business user and their business, or null (no redirect). One round trip.
 * Pass module keys to also return null when this person can't open any of them.
 */
export async function apiBusiness(...modules: AccessKey[]): Promise<Ctx | null> {
  const ctx = await loadApi(...modules);
  return ctx && !planLock(ctx.biz) ? ctx : null;
}

async function loadApi(...modules: AccessKey[]): Promise<Ctx | null> {
  const claims = await sessionClaims();
  if (!claims || claims.kind !== "business") return null;
  const sql = requireSql();
  const [row] = await sql`
    SELECT u.id, u.kind, u.role, u.name, u.email, u.phone, u.business_id, b.name AS business_name, to_jsonb(b) AS biz,
           u.staff_private, (SELECT jsonb_object_agg(x.module, x.level) FROM user_modules x WHERE x.user_id = u.id) AS levels,
           (SELECT coalesce(array_agg(m.module), '{}') FROM business_modules m WHERE m.business_id = b.id AND NOT m.enabled) AS off_modules
    FROM users u JOIN businesses b ON b.id = u.business_id
    WHERE u.id = ${claims.uid} AND u.kind = 'business' AND u.active AND u.session_version = ${claims.sv ?? 1}`;
  if (!row) return null;
  const { biz, off_modules, staff_private, levels, ...rest } = row as User & Saved & { biz: FullBusiness; off_modules: string[] };
  const ctx: Ctx = { me: { ...rest, access: readAccess(levels, staff_private) } as User, biz: { ...biz, id: Number(biz.id), new_orders: 0, off_modules: off_modules ?? [] } };
  return modules.length && !modules.some((m) => isOn(ctx.biz.off_modules, switchOf(m)) && levelOf(ctx.me, m) !== "none") ? null : ctx;
}

/**
 * For API routes of a module: the same, or the error response to send back. "view" to read, "full" to change something.
 * With several modules, having one of them is enough.
 */
export async function apiModule(need: "view" | "full", ...modules: AccessKey[]): Promise<Ctx | Response> {
  const ctx = await loadApi();
  if (!ctx) return fail("Please sign in again.", 401);
  const lock = planLock(ctx.biz);
  if (lock) return fail(LOCK_TEXT[lock], 403);
  const on = modules.filter((m) => isOn(ctx.biz.off_modules, switchOf(m)));
  const name = accessLabel(modules[0]);
  if (!on.length) return fail(`${name} is not switched on for your business.`, 403);
  const levels = on.map((m) => levelOf(ctx.me, m));
  if (levels.includes("full") || (need === "view" && levels.includes("view"))) return ctx;
  return fail(levels.includes("view") ? `You can only view ${name}. Ask the owner to change your access.` : `You don't have access to ${name}. Ask the owner to turn it on for you.`, 403);
}

/** Today / this month in India time. */
export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
export const monthIST = () => todayIST().slice(0, 7);
export const daysInMonth = (m: string) => { const [y, mo] = m.split("-").map(Number); return new Date(y, mo, 0).getDate(); };
export const n = (v: unknown) => Number(v ?? 0) || 0;

/**
 * For pages and actions of a module. "view" to open it, "full" to change something.
 * Goes to the dashboard when the BizGlobal team switched it off for this business, or to the "no access" page when the owner didn't allow it.
 */
export async function requireModule(key: AccessKey, need: "view" | "full" = "view") {
  const ctx = await requireBusiness();
  if (!isOn(ctx.biz.off_modules, switchOf(key))) redirect(`/app?off=${switchOf(key)}`);
  const level = levelOf(ctx.me, key);
  if (level === "none") redirect(`/app/no-access?m=${key}`);
  if (need === "full" && level !== "full") redirect(`/app/no-access?m=${key}&view=1`);
  return ctx;
}

/** For pages and actions only the owner can use. */
export async function requireOwner(page: "settings" | "team" | "activity") {
  const ctx = await requireBusiness();
  if (ctx.me.role !== "owner") redirect(`/app/no-access?m=${page}`);
  return ctx;
}
