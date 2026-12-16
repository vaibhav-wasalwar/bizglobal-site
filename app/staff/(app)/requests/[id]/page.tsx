import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireStaff } from "@/lib/staff-session";
import { toReq } from "@/lib/portal";
import { clock, dayName, days, daysBetween, KIND, MODES, monthOnly, phoneText, range, rupees, shortDay, STATUS, when } from "@/lib/portal-text";
import { Badge, Head, KV } from "../../../bits";
import Cancel from "./Cancel";

export const metadata = { title: "Request" };

export default async function Request({ params }: { params: Promise<{ id: string }> }) {
  const [me, { id }] = await Promise.all([requireStaff(), params]);
  const [row] = /^\d{1,15}$/.test(id) ? await requireSql()`SELECT r.*, from_date::text AS from, to_date::text AS to FROM staff_requests r WHERE id = ${id} AND staff_id = ${me.id}` : [];
  if (!row) notFound();
  const r = toReq(row), d = r.details as { paid?: boolean; half?: string; in?: string; out?: string; month?: string; paid_on?: string; paid_mode?: string; paid_days?: number; unpaid_days?: number; phone?: string; address?: string; emergency_name?: string; emergency_phone?: string; bank?: { last4: string; ifsc: string } };
  const rows: [string, React.ReactNode][] = [];
  if (r.kind === "leave") { rows.push(["Date", range(r.from, r.to)], ["Days", String(daysBetween(r.from, r.to))]); rows.push(r.status === "approved" && d.paid_days !== undefined ? ["Counted as", [d.paid_days && `${days(d.paid_days)} paid`, d.unpaid_days && `${days(d.unpaid_days)} unpaid`].filter(Boolean).join(", ")] : ["Type", d.paid ? "Paid leave" : "Unpaid leave"]); }
  if (r.kind === "half_day") rows.push(["Date", dayName(r.from)], ["Off", `${d.half === "first" ? "First" : "Second"} half`]);
  if (r.kind === "advance") rows.push(["Amount", rupees(r.amount)]);
  if (r.kind === "correction") rows.push(["Date", dayName(r.from)], ["I came at", d.in ? clock(d.in) : "No change"], ["I left at", d.out ? clock(d.out) : "No change"]);
  if (r.kind === "profile") for (const [k, l] of [["phone", "Mobile"], ["address", "Address"], ["emergency_name", "Emergency contact"], ["emergency_phone", "Emergency number"]] as const) if (d[k] !== undefined) rows.push([l, k.endsWith("phone") ? phoneText(d[k]!) || "Removed" : d[k] || "Removed"]);
  if (d.bank) rows.push(["Bank account", `••••${d.bank.last4}`], ["IFSC code", d.bank.ifsc]);
  if (r.reason) rows.push([r.kind === "other" ? "Message" : "Reason", r.reason]);
  rows.push(["Sent", when(r.created_at)]);
  if (r.decided_at) rows.push([STATUS[r.status].label, `${when(r.decided_at)}${r.by ? ` by ${r.by}` : ""}`]);
  if (r.kind === "advance" && r.status === "approved") rows.push(["Money", d.paid_on ? `Given ${shortDay(d.paid_on)} · ${MODES[d.paid_mode || "cash"]}` : "Not given yet"]);
  const again = r.kind === "profile" ? "/staff/profile/edit" : `/staff/requests/new/${r.kind}`;
  return (
    <>
      <Head title={KIND[r.kind].label} back="/staff/requests"><Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge></Head>
      <div className="sa-col sa-narrow">
        <section className="sa-card"><KV rows={rows} /></section>
        {r.note && <p className={`sa-note ${r.status === "rejected" ? "bad" : "good"}`}>“{r.note}”</p>}
        {r.kind === "advance" && r.status === "approved" && d.month && <p className="mu sm">{rupees(r.amount)} will be cut from your {monthOnly(d.month)} salary.</p>}
        {r.status === "pending" && <><p className="sa-note">Your owner or manager will answer. You will see it here.</p><Cancel id={r.id} what={KIND[r.kind].label.toLowerCase()} /></>}
        {(r.status === "rejected" || r.status === "cancelled") && me.settings.kinds[r.kind].on && <Link className="sa-btn pri" href={again}>Ask again</Link>}
      </div>
    </>
  );
}
