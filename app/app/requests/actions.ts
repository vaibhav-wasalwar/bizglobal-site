"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireModule } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { canEditPrivate } from "@/lib/staff";
import type { User } from "@/lib/users";
import { advanceMonth, canAnswer, notice, settingsFor, splitLeave, today, toReq, type PortalSettings, type Req } from "@/lib/portal";
import { addDay, daysBetween, isTime, KIND, MODES, reqLine, worked } from "@/lib/portal-text";

export type Answer = { approve: boolean; note?: string; paid?: boolean; mode?: string; status?: string };
export type AnswerResult = { done: number; error?: string };
type Ctx = { me: User; biz: { id: number }; s: PortalSettings; priv: boolean };

async function ctx(): Promise<Ctx> {
  const { me, biz } = await requireModule("staff", "full");
  const [s, priv] = await Promise.all([settingsFor(biz.id), canEditPrivate(me)]);
  return { me, biz, s, priv };
}

/** Answers one or more requests. Each one, with everything it changes, is saved together or not at all. */
export async function answer(ids: number[], a: Answer): Promise<AnswerResult> {
  const c = await ctx();
  let done = 0;
  const problems: string[] = [];
  for (const id of [...new Set(ids.map(Number))].slice(0, 100)) {
    try {
      const p = await answerOne(c, id, a);
      if (p) problems.push(p); else done++;
    } catch (e) {
      console.error("[staff request]", id, (e as Error).message);
      problems.push("One request couldn't be saved. Please try again.");
    }
  }
  revalidatePath("/app", "layout");
  return { done, error: [...new Set(problems)].join(" ") || undefined };
}

async function answerOne({ me, biz, s, priv }: Ctx, id: number, a: Answer): Promise<string> {
  const sql = requireSql();
  const [row] = await sql`SELECT r.*, r.from_date::text AS from, r.to_date::text AS to, s.name AS staff, s.active, coalesce(s.joined_on, (s.created_at AT TIME ZONE 'Asia/Kolkata')::date)::text AS since
    FROM staff_requests r JOIN staff s ON s.id = r.staff_id WHERE r.id = ${id} AND r.business_id = ${biz.id}`;
  if (!row || row.status !== "pending") return "One request was already answered or taken back.";
  const r: Req = toReq(row), staff = String(row.staff);
  if (!canAnswer(r.kind, s, me.role === "owner", priv)) return `Only the owner can answer "${KIND[r.kind].label}" requests.`;
  const note = String(a.note || "").trim().slice(0, 300), token = randomUUID(), by = me.name || "Owner";
  const extra: Record<string, unknown> = {};
  // Every change below happens only if this very answer won (decision_id), so two people answering at once can't apply it twice.
  const effects = [];

  if (a.approve) {
    if (!row.active) return `${staff} is marked as left. Reject the request, or set them active first.`;
    if (r.kind === "leave") {
      const dates = Array.from({ length: daysBetween(r.from, r.to) }, (_, i) => addDay(r.from, i));
      const { paid, unpaid } = r.details.paid ? await splitLeave(r.staff_id, dates, s, String(row.since), id) : { paid: [] as string[], unpaid: dates };
      Object.assign(extra, { paid_days: paid.length, unpaid_days: unpaid.length });
      for (const [list, status] of [[paid, "leave"], [unpaid, "absent"]] as const) if (list.length) effects.push(sql`
        INSERT INTO attendance (business_id, staff_id, date, status, request_id) SELECT r.business_id, r.staff_id, d, ${status}, r.id FROM staff_requests r, unnest(${list}::date[]) d
        WHERE r.id = ${id} AND r.decision_id = ${token}::uuid ON CONFLICT (staff_id, date) DO UPDATE SET status = excluded.status, request_id = excluded.request_id`);
    } else if (r.kind === "half_day") {
      effects.push(sql`INSERT INTO attendance (business_id, staff_id, date, status, request_id) SELECT business_id, staff_id, from_date, 'half', id FROM staff_requests
        WHERE id = ${id} AND decision_id = ${token}::uuid ON CONFLICT (staff_id, date) DO UPDATE SET status = 'half', request_id = excluded.request_id`);
    } else if (r.kind === "advance") {
      extra.month = await advanceMonth(r.staff_id);
      if (a.paid) {
        Object.assign(extra, { paid_on: today(), paid_mode: MODES[a.mode || ""] ? a.mode : "cash" });
        effects.push(sql`INSERT INTO salary_advances (business_id, staff_id, month, amount, note, request_id) SELECT business_id, staff_id, ${extra.month}, amount, left(reason, 200), id FROM staff_requests WHERE id = ${id} AND decision_id = ${token}::uuid`);
      }
    } else if (r.kind === "correction") {
      const i = String(r.details.in || ""), o = String(r.details.out || "");
      if ((i && !isTime(i)) || (o && !isTime(o))) return "The times in this request don't look right.";
      const [old] = await sql`SELECT check_in, check_out FROM attendance WHERE staff_id = ${r.staff_id} AND date = ${r.from}::date`;
      const ci = i || String(old?.check_in || ""), co = o || String(old?.check_out || "");
      const status = a.status === "half" || a.status === "present" ? a.status : ci && co && worked(ci, co) < 300 ? "half" : "present";
      extra.status = status;
      effects.push(sql`INSERT INTO attendance (business_id, staff_id, date, status, check_in, check_out, request_id) SELECT business_id, staff_id, from_date, ${status}, ${i || null}, ${o || null}, id FROM staff_requests
        WHERE id = ${id} AND decision_id = ${token}::uuid ON CONFLICT (staff_id, date) DO UPDATE SET status = excluded.status, check_in = coalesce(excluded.check_in, attendance.check_in), check_out = coalesce(excluded.check_out, attendance.check_out), request_id = excluded.request_id`);
    } else if (r.kind === "profile") {
      const d = r.details as Record<string, string | undefined> & { bank?: never };
      const bank = r.details.bank as { enc?: string; last4: string; ifsc: string } | undefined;
      if (d.phone) effects.push(
        // Keeps the same staff app login on the new number, unless that login is also used for another job or the number has a login already. Then they log in fresh.
        sql`UPDATE staff_logins l SET phone = ${d.phone}, verified_at = NULL FROM staff s WHERE s.id = ${r.staff_id} AND l.id = s.login_id AND EXISTS (SELECT 1 FROM staff_requests WHERE id = ${id} AND decision_id = ${token}::uuid)
          AND NOT EXISTS (SELECT 1 FROM staff o WHERE o.login_id = l.id AND o.id <> s.id) AND NOT EXISTS (SELECT 1 FROM staff_logins x WHERE x.phone = ${d.phone})`);
      effects.push(sql`UPDATE staff SET phone = coalesce(${d.phone ?? null}, phone), address = coalesce(${d.address ?? null}, address), emergency_name = coalesce(${d.emergency_name ?? null}, emergency_name),
          emergency_phone = coalesce(${d.emergency_phone ?? null}, emergency_phone), bank_enc = coalesce(${bank?.enc ?? null}, bank_enc), bank_last4 = coalesce(${bank?.last4 ?? null}, bank_last4), bank_ifsc = coalesce(${bank?.ifsc ?? null}, bank_ifsc)
        WHERE id = ${r.staff_id} AND business_id = ${biz.id} AND EXISTS (SELECT 1 FROM staff_requests WHERE id = ${id} AND decision_id = ${token}::uuid)`);
    }
  }
  const status = a.approve ? "approved" : "rejected";
  const line = r.kind === "other" ? r.reason.slice(0, 80) : reqLine(r);
  const res = await sql.transaction([
    sql`UPDATE staff_requests SET status = ${status}, decision_id = ${token}::uuid, decided_by = ${me.id}, decided_by_name = ${by}, decided_at = now(), decision_note = ${note},
        details = (details || ${JSON.stringify(extra)}::jsonb) #- '{bank,enc}' WHERE id = ${id} AND status = 'pending' RETURNING id`,
    ...effects,
    sql`INSERT INTO staff_notices (business_id, staff_id, icon, title, body, href) SELECT business_id, staff_id, ${KIND[r.kind].icon}, ${`${KIND[r.kind].label} ${status}`}, ${note ? `${line}. ${note}` : line}, ${`/staff/requests/${id}`}
        FROM staff_requests WHERE id = ${id} AND decision_id = ${token}::uuid`,
  ]);
  if (!res[0].length) return "One request was already answered or taken back.";
  logActivity(me, "staff", `${a.approve ? "Approved" : "Rejected"} ${staff}'s request: ${KIND[r.kind].label}`);
  return "";
}

/** The money for an approved advance was handed over: from now on it counts on the Salary page. */
export async function advanceGiven(id: number, mode: string): Promise<AnswerResult> {
  const { me, biz, s, priv } = await ctx();
  if (!canAnswer("advance", s, me.role === "owner", priv)) return { done: 0, error: "Only the owner can do this." };
  const sql = requireSql();
  const [q] = await sql`SELECT staff_id FROM staff_requests WHERE id = ${Number(id) || 0} AND business_id = ${biz.id}`;
  if (!q) return { done: 0, error: "Request not found." };
  const extra = { month: await advanceMonth(Number(q.staff_id)), paid_on: today(), paid_mode: MODES[mode] ? mode : "cash" };
  const r = await sql`WITH r AS (UPDATE staff_requests SET details = details || ${JSON.stringify(extra)}::jsonb WHERE id = ${Number(id) || 0} AND business_id = ${biz.id} AND kind = 'advance' AND status = 'approved' AND NOT (details ? 'paid_on') RETURNING *)
    INSERT INTO salary_advances (business_id, staff_id, month, amount, note, request_id) SELECT business_id, staff_id, ${extra.month}, amount, left(reason, 200), id FROM r RETURNING staff_id, amount`;
  if (r.length) logActivity(me, "staff", `Gave an approved advance of ₹${Number(r[0].amount).toLocaleString("en-IN")}`);
  if (r.length) await notice(biz.id, Number(r[0].staff_id), "rupee", "Advance given", `₹${Number(r[0].amount).toLocaleString("en-IN")}, ${MODES[extra.paid_mode]}`, `/staff/requests/${id}`);
  revalidatePath("/app", "layout");
  return r.length ? { done: 1 } : { done: 0, error: "This advance is already marked as given." };
}
