import { requireSql } from "./db";
import { monthIST, n, todayIST } from "./biz";
import { payroll } from "./payroll";
import { addMonth, KINDS, type ReqKind, type ReqStatus } from "./portal-text";

export type PortalSettings = {
  /** on: staff may ask for it. manager: logins that aren't the owner may answer it. */
  kinds: Record<ReqKind, { on: boolean; manager: boolean }>;
  paidLeaves: number; carry: boolean; warnPct: number; slips: boolean;
};
const STANDARD: PortalSettings = {
  kinds: { leave: { on: true, manager: true }, half_day: { on: true, manager: true }, advance: { on: true, manager: false }, correction: { on: true, manager: true }, profile: { on: true, manager: false }, other: { on: true, manager: true } },
  paidLeaves: 2, carry: false, warnPct: 50, slips: true,
};
export function portalSettings(saved: unknown): PortalSettings {
  const s = (saved && typeof saved === "object" ? saved : {}) as Partial<PortalSettings>;
  return { ...STANDARD, ...s, kinds: Object.fromEntries(KINDS.map((k) => [k, { ...STANDARD.kinds[k], ...s.kinds?.[k] }])) as PortalSettings["kinds"] };
}
export async function settingsFor(bizId: number) {
  const [r] = await requireSql()`SELECT settings FROM staff_portal_settings WHERE business_id = ${bizId}`;
  return portalSettings(r?.settings);
}

/** Requests about money or ID details: only people who may see salaries and documents get to open them. */
export const PRIVATE_KINDS: ReqKind[] = ["advance", "profile"];
export const canAnswer = (kind: ReqKind, s: PortalSettings, owner: boolean, priv: boolean) =>
  owner || (s.kinds[kind].manager && (priv || !PRIVATE_KINDS.includes(kind)));

export type Req = {
  id: number; staff_id: number; kind: ReqKind; from: string; to: string; amount: number; details: Record<string, unknown>; reason: string;
  status: ReqStatus; by: string; decided_at: string; note: string; created_at: string;
};
export const toReq = (r: Record<string, unknown>): Req => ({
  id: Number(r.id), staff_id: Number(r.staff_id), kind: r.kind as ReqKind, from: String(r.from || ""), to: String(r.to || ""), amount: n(r.amount),
  details: (r.details ?? {}) as Record<string, unknown>, reason: String(r.reason || ""), status: r.status as ReqStatus, by: String(r.decided_by_name || ""),
  decided_at: r.decided_at ? new Date(r.decided_at as string).toISOString() : "", note: String(r.decision_note || ""), created_at: new Date(r.created_at as string).toISOString(),
});

/** Waiting requests, for the number in the side menu. 0 when the staff portal isn't set up yet. */
export async function waitingCount(bizId: number, userId: number): Promise<number> {
  try {
    const [r] = await requireSql()`SELECT count(*)::int AS n FROM staff_requests r JOIN staff s ON s.id = r.staff_id WHERE r.business_id = ${bizId} AND r.status = 'pending' AND s.active
      AND (r.kind NOT IN ('advance', 'profile') OR EXISTS (SELECT 1 FROM users u WHERE u.id = ${userId} AND (u.role = 'owner' OR u.staff_private)))`;
    return Number(r.n);
  } catch { return 0; }
}

export type Leave = { month: string; allowed: number; used: number; left: number; waiting: number };
/**
 * Paid leave for one month. Used = days marked "Leave" in attendance, whoever marked them.
 * With carry-over on, unused days add up from January, or from when the person joined if that is later.
 */
export async function leaveFor(staffId: number, month: string, s: PortalSettings, since: string, notRequest = 0): Promise<Leave> {
  const start = s.carry ? [`${month.slice(0, 4)}-01`, since.slice(0, 7)].sort()[1] : month;
  const first = start > month ? month : start;
  const sql = requireSql();
  const [[u], [w]] = await Promise.all([
    sql`SELECT count(*) FILTER (WHERE to_char(date, 'YYYY-MM') = ${month})::int AS used, count(*) FILTER (WHERE to_char(date, 'YYYY-MM') < ${month})::int AS before
        FROM attendance WHERE staff_id = ${staffId} AND status = 'leave' AND to_char(date, 'YYYY-MM') BETWEEN ${first} AND ${month}`,
    sql`SELECT count(*)::int AS n FROM staff_requests r, generate_series(r.from_date, r.to_date, interval '1 day') d
        WHERE r.staff_id = ${staffId} AND r.id <> ${notRequest} AND r.kind = 'leave' AND r.status = 'pending' AND r.details->>'paid' = 'true' AND to_char(d, 'YYYY-MM') = ${month}`,
  ]);
  let months = 1;
  for (let m = first; m < month; m = addMonth(m, 1)) months++;
  const allowed = Math.max(0, s.paidLeaves * months - Number(u.before));
  return { month, allowed, used: Number(u.used), left: Math.max(0, allowed - Number(u.used)), waiting: Number(w.n) };
}

/** Splits leave dates into paid and unpaid: the first days use up what is left, month by month. */
export async function splitLeave(staffId: number, dates: string[], s: PortalSettings, since: string, notRequest = 0) {
  const paid: string[] = [], unpaid: string[] = [];
  for (const m of [...new Set(dates.map((d) => d.slice(0, 7)))]) {
    const l = await leaveFor(staffId, m, s, since, notRequest);
    let left = l.left - (s.carry ? paid.length : 0); // with carry-over, days used in the earlier month come off this one too
    for (const d of dates.filter((x) => x.startsWith(m))) (left-- > 0 ? paid : unpaid).push(d);
  }
  return { paid, unpaid };
}

/** This person's pay for a month, worked out the same way as the Salary page. */
export async function payFor(bizId: number, staffId: number, month = monthIST()) {
  return (await payroll(bizId, month)).rows.find((r) => r.id === staffId) ?? null;
}

/** The month a new advance is cut from: this one, or the next if this month's salary is already paid. */
export async function advanceMonth(staffId: number) {
  const m = monthIST();
  const [p] = await requireSql()`SELECT 1 FROM salary_payments WHERE staff_id = ${staffId} AND month = ${m}`;
  return p ? addMonth(m, 1) : m;
}
export const today = todayIST;

/** Puts a message under the bell in the staff app. Never stops the action it belongs to. */
export async function notice(bizId: number, staffId: number, icon: string, title: string, body: string, href: string) {
  try { await requireSql()`INSERT INTO staff_notices (business_id, staff_id, icon, title, body, href) VALUES (${bizId}, ${staffId}, ${icon}, ${title}, ${body}, ${href})`; }
  catch (e) { console.error("[staff notice]", (e as Error).message); }
}
