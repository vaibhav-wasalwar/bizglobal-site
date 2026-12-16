import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireSql } from "./db";
import { cookieOpts, sign, verify } from "./session";
import { verifyPassword } from "./password";
import { portalSettings, type PortalSettings } from "./portal";

// The staff app has its own cookie, separate from owner, team and customer logins, so a staff login can never open /app.
export const STAFF_COOKIE = "bg_staff";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
type Claims = { kind: "staff"; lid: number; sv: number; sid?: number };

export type StaffJob = { id: number; name: string; role: string; business_id: number; business: string };
export type StaffMe = StaffJob & {
  login_id: number; phone: string; joined: string; since: string; settings: PortalSettings;
  /** Salary pages: off when the owner hides slips or the business doesn't have the Salary tool. */
  salaryOn: boolean; unread: number; jobs: StaffJob[];
};

const claims = cache(async (): Promise<Claims | null> => {
  const c = await verify<Claims>((await cookies()).get(STAFF_COOKIE)?.value);
  return c?.kind === "staff" && c.lid ? c : null;
});

export async function startStaffSession(loginId: number, staffId?: number) {
  const sql = requireSql();
  const [l] = await sql`UPDATE staff_logins SET failed_tries = 0, locked_until = NULL, last_seen_at = now() WHERE id = ${loginId} RETURNING session_version, verified_at IS NOT NULL AS verified`;
  // A number proved with a code opens every job that has that number.
  if (l.verified) await sql`UPDATE staff s SET login_id = l.id FROM staff_logins l WHERE l.id = ${loginId} AND s.phone = l.phone AND s.login_id IS DISTINCT FROM l.id`;
  await setCookie({ kind: "staff", lid: loginId, sv: Number(l.session_version), ...(staffId ? { sid: staffId } : {}) });
}
const setCookie = async (c: Claims) => { (await cookies()).set(STAFF_COOKIE, await sign(c, MAX_AGE), cookieOpts(MAX_AGE)); };
export async function endStaffSession() { (await cookies()).delete(STAFF_COOKIE); }
export async function pickJob(staffId: number) {
  const c = await claims();
  if (c) await setCookie({ kind: "staff", lid: c.lid, sv: c.sv, sid: staffId });
}

type Loaded = { state: "ok"; me: StaffMe } | { state: "out" } | { state: "off"; business: string };

/** Checks the database on every request, so a person marked as left, or switched off, loses access at once. */
const load = cache(async (): Promise<Loaded> => {
  const c = await claims();
  if (!c) return { state: "out" };
  const rows = await requireSql()`
    SELECT s.id, s.name, s.role, s.business_id, b.name AS business, s.phone, s.active AND NOT s.app_off AS on, s.joined_on::text AS joined,
      (s.created_at AT TIME ZONE 'Asia/Kolkata')::date::text AS since, p.settings,
      (SELECT coalesce(array_agg(m.module), '{}') FROM business_modules m WHERE m.business_id = b.id AND NOT m.enabled) AS off_modules,
      (SELECT count(*) FROM staff_notices n WHERE n.staff_id = s.id AND n.read_at IS NULL)::int AS unread
    FROM staff_logins l JOIN staff s ON s.login_id = l.id AND s.phone = l.phone JOIN businesses b ON b.id = s.business_id
      LEFT JOIN staff_portal_settings p ON p.business_id = b.id
    WHERE l.id = ${c.lid} AND l.session_version = ${c.sv} ORDER BY s.id`;
  if (!rows.length) return { state: "out" };
  const open = rows.filter((r) => r.on && !r.off_modules.includes("staff"));
  if (!open.length) return { state: "off", business: String(rows[0].business) };
  const job = (r: (typeof rows)[number]): StaffJob => ({ id: Number(r.id), name: String(r.name), role: String(r.role || ""), business_id: Number(r.business_id), business: String(r.business) });
  const r = open.find((x) => Number(x.id) === c.sid) ?? open[0];
  const settings = portalSettings(r.settings);
  return { state: "ok", me: { ...job(r), login_id: c.lid, phone: String(r.phone), joined: String(r.joined || ""), since: String(r.joined || r.since), settings,
    salaryOn: settings.slips && !r.off_modules.includes("salary"), unread: Number(r.unread), jobs: open.map(job) } };
});

/** For pages and actions of the staff app: the signed-in staff member at the restaurant they picked, or a redirect. */
export async function requireStaff(): Promise<StaffMe> {
  const r = await load();
  if (r.state === "out") redirect("/staff/login");
  if (r.state === "off") redirect("/staff/off");
  return r.me;
}
/** Same for API routes and the login page: null instead of a redirect. */
export async function staffOrNull() { const r = await load(); return r.state === "ok" ? r.me : null; }
export async function staffOffAt() { const r = await load(); return r.state === "off" ? r.business : ""; }

const TRIES = 5;
/**
 * Checks a PIN. Every try is counted before it is checked, so many tries at once can't get past the limit.
 * 5 wrong PINs lock the login for 15 minutes, and each further 5 double that (up to a day), because a PIN is only 4 digits.
 */
export async function checkPin(phone: string, pin: string): Promise<{ id?: number; error?: string; lockedMin?: number }> {
  const sql = requireSql();
  const [l] = await sql`
    UPDATE staff_logins SET failed_tries = failed_tries + 1,
      locked_until = CASE WHEN (failed_tries + 1) % ${TRIES}::int = 0 THEN now() + make_interval(mins => least(1440, 15 * power(2, (failed_tries + 1) / ${TRIES}::int - 1))::int) END
    WHERE phone = ${phone} AND pin_hash IS NOT NULL AND (locked_until IS NULL OR locked_until < now())
    RETURNING id, pin_hash, failed_tries, ceil(extract(epoch FROM locked_until - now()) / 60)::int AS mins`;
  if (!l) {
    const [x] = await sql`SELECT ceil(extract(epoch FROM locked_until - now()) / 60)::int AS mins FROM staff_logins WHERE phone = ${phone} AND locked_until > now()`;
    return x ? { error: "Too many wrong PINs.", lockedMin: Math.max(1, Number(x.mins)) } : { error: "Wrong PIN." };
  }
  if (await verifyPassword(pin, String(l.pin_hash))) {
    await sql`UPDATE staff_logins SET failed_tries = 0, locked_until = NULL WHERE id = ${l.id}`;
    return { id: Number(l.id) };
  }
  if (l.mins) return { error: "Too many wrong PINs.", lockedMin: Number(l.mins) };
  const left = TRIES - (Number(l.failed_tries) % TRIES);
  return { error: `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.` };
}

export const pinProblem = (p: string) =>
  !/^\d{4}$/.test(p) ? "The PIN must be 4 digits." : /^(\d)\1{3}$/.test(p) || "0123456789".includes(p) || "9876543210".includes(p) ? "This PIN is too easy to guess. Choose another one." : "";
