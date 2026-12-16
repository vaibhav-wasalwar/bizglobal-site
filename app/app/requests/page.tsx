import Link from "next/link";
import { requireSql } from "@/lib/db";
import { inr, monthIST, requireModule } from "@/lib/biz";
import { payroll } from "@/lib/payroll";
import { canSeePrivate } from "@/lib/staff";
import { advanceMonth, canAnswer, leaveFor, PRIVATE_KINDS, settingsFor, splitLeave, toReq, type Req } from "@/lib/portal";
import { addDay, ATT, clock, dayName, days, daysBetween, initials, isKind, KIND, KINDS, MODES, monthOnly, phoneText, reqLine, shortDay, when } from "@/lib/portal-text";
import "./portal.css";
import Filters from "./Filters";
import Inbox, { type Item } from "./Inbox";

export const metadata = { title: "Requests" };
const TABS = [["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"], ["all", "All"]] as const;

export default async function Requests({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [sp, { me, biz }] = await Promise.all([searchParams, requireModule("staff")]);
  const tab = TABS.find((t) => t[0] === sp.tab)?.[0] ?? "pending";
  const kind = isKind(sp.type) ? sp.type : "", who = Number(sp.staff) || 0, month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month || "") ? sp.month! : "";
  const sql = requireSql(), owner = me.role === "owner";
  const [s, priv] = await Promise.all([settingsFor(biz.id), canSeePrivate(me)]);
  const kinds = KINDS.filter((k) => priv || !PRIVATE_KINDS.includes(k));
  const [rows, staff, [count]] = await Promise.all([
    sql`SELECT r.*, r.from_date::text AS from, r.to_date::text AS to, s.name, s.role, s.phone AS now_phone, s.address AS now_address, s.emergency_name AS now_ename, s.emergency_phone AS now_ephone, s.bank_last4 AS now_last4, s.bank_ifsc AS now_ifsc,
          coalesce(s.joined_on, (s.created_at AT TIME ZONE 'Asia/Kolkata')::date)::text AS since
        FROM staff_requests r JOIN staff s ON s.id = r.staff_id
        WHERE r.business_id = ${biz.id} AND r.kind = ANY(${kinds}) AND (${tab} = 'all' AND r.status <> 'cancelled' OR r.status = ${tab}) AND (r.status <> 'pending' OR s.active)
          AND (${kind} = '' OR r.kind = ${kind}) AND (${who}::bigint = 0 OR r.staff_id = ${who}::bigint) AND (${month} = '' OR to_char(r.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') = ${month})
        ORDER BY r.status = 'pending' DESC, coalesce(r.decided_at, r.created_at) DESC LIMIT 200`,
    sql`SELECT id, name, active FROM staff WHERE business_id = ${biz.id} ORDER BY active DESC, name`,
    sql`SELECT count(*)::int AS n FROM staff_requests r JOIN staff s ON s.id = r.staff_id WHERE r.business_id = ${biz.id} AND r.status = 'pending' AND s.active AND r.kind = ANY(${kinds})`,
  ]);
  const reqs = rows.map((x) => ({ x, r: toReq(x) })), open = reqs.filter(({ r }) => r.status === "pending");
  const [pay, att, paidMonths] = await Promise.all([
    open.some(({ r }) => r.kind === "advance") ? payroll(biz.id, monthIST()).then((p) => p.rows) : [],
    open.some(({ r }) => r.kind === "correction") ? sql`SELECT staff_id, date::text AS day, status, check_in, check_out FROM attendance WHERE business_id = ${biz.id} AND (staff_id, date) IN (SELECT staff_id, from_date FROM staff_requests WHERE business_id = ${biz.id} AND status = 'pending' AND kind = 'correction')` : [],
    open.length ? sql`SELECT staff_id, month FROM salary_payments WHERE business_id = ${biz.id} AND staff_id = ANY(${open.map(({ r }) => r.staff_id)}::bigint[])` : [],
  ]);
  const team = staff.filter((x) => x.active).length;

  /** What the owner should know before answering. */
  async function info(x: Record<string, unknown>, r: Req): Promise<Partial<Item>> {
    const late = (m: string) => (paidMonths.some((p) => Number(p.staff_id) === r.staff_id && p.month === m) ? `The ${monthOnly(m)} salary is already paid, so that payment will not change.` : "");
    if (r.kind === "leave" || r.kind === "half_day") {
      const dates = Array.from({ length: daysBetween(r.from, r.to) }, (_, i) => addDay(r.from, i));
      const [bal, split, [off]] = await Promise.all([
        leaveFor(r.staff_id, r.from.slice(0, 7), s, String(x.since), r.id),
        r.kind === "leave" && r.details.paid ? splitLeave(r.staff_id, dates, s, String(x.since), r.id) : null,
        sql`SELECT count(DISTINCT a.staff_id)::int AS n FROM attendance a JOIN staff o ON o.id = a.staff_id AND o.active WHERE a.business_id = ${biz.id} AND a.staff_id <> ${r.staff_id} AND a.date BETWEEN ${r.from}::date AND ${r.to}::date AND a.status IN ('leave', 'absent')`,
      ]);
      const left = `${bal.left} paid ${bal.left === 1 ? "leave" : "leaves"} left in ${monthOnly(r.from.slice(0, 7))}`, here = `${team - 1 - Number(off.n)} of ${team} staff ${r.from === r.to ? "that day" : "on those days"}`;
      if (r.kind === "half_day") return { know: `Only for the ${r.details.half === "first" ? "first" : "second"} half`, know2: here, facts: [["Staff that day", here]], effect: "Will be marked as a half day, and the salary page will count half a day.", warn: late(r.from.slice(0, 7)) };
      const u = split ? split.unpaid.length : dates.length;
      return { know: r.details.paid ? left : "Asked for unpaid leave", know2: u && r.details.paid ? `${days(u)} would be unpaid` : here, facts: [["Type", r.details.paid ? "Paid" : "Unpaid"], ["Paid leave", left], ["Staff", here]],
        effect: !u ? `Will be marked as paid leave. ${Math.max(0, bal.left - (split?.paid.filter((d) => d.startsWith(bal.month)).length ?? 0))} left in ${monthOnly(bal.month)} after this.` : "", warn: [u && r.details.paid ? `${days(split!.paid.length)} paid and ${days(u)} unpaid.` : u ? `${days(u)} without pay.` : "", late(r.from.slice(0, 7))].filter(Boolean).join(" ") };
    }
    if (r.kind === "advance") {
      const p = pay.find((y) => y.id === r.staff_id), earned = p?.earned ?? 0, taken = p?.advance ?? 0, m = await advanceMonth(r.staff_id);
      const over = r.amount + taken > (earned * s.warnPct) / 100;
      return { know: `Earned so far ${inr(earned)}`, know2: `Advance taken ${inr(taken)}`, high: over, facts: [["Earned so far", inr(earned)], ["Already taken", inr(taken)]], effect: `Will be cut from the ${monthOnly(m)} salary.`, warn: over ? `With this, advances are above ${s.warnPct}% of what is earned so far.` : "" };
    }
    if (r.kind === "correction") {
      const a = att.find((y) => Number(y.staff_id) === r.staff_id && y.day === r.from), now = a ? ATT[a.status].label : "Not marked";
      const t = (v: unknown) => (v ? clock(String(v)) : "No record");
      return { know: a?.check_in || a?.check_out ? `${t(a?.check_in)} to ${t(a?.check_out)}` : "No times recorded", know2: `${now} now`, change: [["Check in", t(a?.check_in), r.details.in ? clock(String(r.details.in)) : "No change"], ["Check out", t(a?.check_out), r.details.out ? clock(String(r.details.out)) : "No change"]], nowStatus: now, warn: late(r.from.slice(0, 7)) };
    }
    if (r.kind === "profile") {
      const d = r.details as Record<string, string | undefined>, bank = r.details.bank as { last4: string; ifsc: string } | undefined, none = "Not added";
      const change: [string, string, string][] = [];
      if (d.phone !== undefined) change.push(["Mobile", phoneText(String(x.now_phone)) || none, phoneText(d.phone)]);
      if (d.address !== undefined) change.push(["Address", String(x.now_address) || none, d.address || "Removed"]);
      if (d.emergency_name !== undefined) change.push(["Emergency contact", String(x.now_ename) || none, d.emergency_name || "Removed"]);
      if (d.emergency_phone !== undefined) change.push(["Emergency number", phoneText(String(x.now_ephone)) || none, phoneText(d.emergency_phone) || "Removed"]);
      if (bank) change.push(["Bank account", x.now_last4 ? `••••${x.now_last4}` : none, `••••${bank.last4}`], ["IFSC", String(x.now_ifsc) || none, bank.ifsc]);
      return { know: bank ? "Bank account change" : "Changes the staff profile", know2: bank ? "Call to check before you approve" : "", change, warn: bank ? `Call ${String(x.name).split(" ")[0]} to check before you approve a bank change.` : "" };
    }
    return { effect: "Nothing changes in attendance or salary." };
  }
  const items: Item[] = await Promise.all(reqs.map(async ({ x, r }) => ({
    id: r.id, staffId: r.staff_id, name: String(x.name), role: String(x.role || ""), initials: initials(String(x.name)), kind: r.kind, what: r.kind === "other" ? "Message" : reqLine(r), reason: r.reason, status: r.status, sent: when(r.created_at),
    by: r.by, at: r.decided_at ? when(r.decided_at) : "", note: r.note, can: canAnswer(r.kind, s, owner, priv),
    given: r.kind !== "advance" || r.status !== "approved" ? "" : r.details.paid_on ? `Given ${shortDay(String(r.details.paid_on))} · ${MODES[String(r.details.paid_mode)] ?? ""}` : "no",
    date: r.from ? dayName(r.from) : "", ...(r.status === "pending" ? await info(x, r) : {}),
  })));
  const url = (t: string) => `/app/requests?${new URLSearchParams({ tab: t, ...(kind ? { type: kind } : {}), ...(who ? { staff: String(who) } : {}), ...(month ? { month } : {}) })}`;
  return (
    <>
      <div className="app-top"><div><h1>Requests</h1><p className="muted" style={{ margin: 0 }}>What your staff ask for in the staff app.</p></div>
        <Filters tab={tab} type={kind} staff={who} month={month} kinds={kinds.map((k) => [k, KIND[k].label])} people={staff.map((x) => [Number(x.id), String(x.name)])} /></div>
      <div className="chips rq-tabs">{TABS.map(([k, l]) => <Link key={k} href={url(k)} className={k === tab ? "on" : ""} aria-current={k === tab ? "page" : undefined}>{l}{k === "pending" && count.n > 0 ? ` ${count.n}` : ""}</Link>)}</div>
      <Inbox key={tab} items={items} pending={tab === "pending"} filtered={!!(kind || who || month)} />
    </>
  );
}
