import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { fmtDate, inr, requireBusiness, todayIST } from "@/lib/biz";
import { CATEGORIES, PRIORITIES, businessStatus } from "@/lib/tickets";
import { cycleLabel, daysBetween, shortDay } from "@/lib/subscriptions";
import { raiseTicket } from "./actions";

export const metadata = { title: "Help & support" };
type R = Record<string, unknown>;
const URGENCY: Record<string, string> = { low: "Low", normal: "Normal", urgent: "Urgent: shop work stopped" };

export default async function HelpPage() {
  const { me, biz } = await requireBusiness();
  const sql = requireSql();
  const [tickets, [plan]] = await Promise.all([
    sql`SELECT t.id, t.number, t.subject, t.status, t.last_from, t.updated_at FROM tickets t WHERE t.business_id = ${biz.id}
        ORDER BY (t.status = 'solved'), t.updated_at DESC LIMIT 50` as Promise<R[]>,
    sql`SELECT b.status, b.trial_ends_on::text AS trial, p.name, p.price_monthly, s.cycle, s.price, s.period_end::text AS pe, am.name AS am_name
        FROM businesses b LEFT JOIN plans p ON p.id = b.plan_id LEFT JOIN subscriptions s ON s.business_id = b.id LEFT JOIN users am ON am.id = b.account_manager_id
        WHERE b.id = ${biz.id}` as Promise<R[]>,
  ]);
  const today = todayIST();
  const contact = plan?.am_name ? `your account manager ${String(plan.am_name).split(" ")[0]}` : "the BizGlobal team";
  let planNote: React.ReactNode = null;
  if (plan?.status === "trial") {
    const d = plan.trial ? daysBetween(today, String(plan.trial)) : null;
    planNote = <>Your plan: <b>{String(plan.name ?? "Free trial")} · {d === null ? "free trial" : d < 0 ? "trial has ended" : d === 0 ? "trial ends today" : `trial ends ${shortDay(String(plan.trial))}`}</b>. To continue{plan.price_monthly ? ` (${inr(Number(plan.price_monthly))}/month)` : ""}, pay BizGlobal and share the payment screenshot with {contact}, or raise a ticket below with type “Payment”.</>;
  } else if (plan?.status === "active" && plan.pe) {
    planNote = <>Your plan: <b>{String(plan.name ?? "")} · {cycleLabel(String(plan.cycle)).toLowerCase()}</b>, paid up to <b>{shortDay(String(plan.pe))}</b>{String(plan.pe) < today ? " (renewal pending)" : ""}. Questions about billing? Talk to {contact}.</>;
  }

  return (
    <>
      <div className="app-top"><div><h1>Help & support</h1><p className="muted" style={{ margin: 0 }}>Facing a problem? Tell us here. The BizGlobal team replies on this page.</p></div></div>
      <div className="biz-two">
        <div className="app-card">
          <h2>Raise a ticket</h2>
          <ActionForm action={raiseTicket} submit="Send to BizGlobal" busyText="Sending…">
            <label>What is it about?<select name="category" defaultValue="pos">{CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label>Subject<input name="subject" maxLength={160} required placeholder="e.g. Bill print not coming" /></label>
            <label>Explain the problem<textarea name="body" rows={4} maxLength={5000} required placeholder="What happened, since when, on which screen…" /></label>
            <div>
              <label style={{ display: "block", marginBottom: 6 }}>How urgent?</label>
              <div className="chips" style={{ margin: 0 }}>
                {PRIORITIES.map(([k]) => <label key={k} className="pill-radio"><input type="radio" name="priority" value={k} defaultChecked={k === "normal"} style={{ display: "none" }} />{URGENCY[k]}</label>).reverse()}
              </div>
            </div>
            <label>Screenshot link (optional)<input name="link" type="url" maxLength={500} placeholder="https://…" /></label>
          </ActionForm>
        </div>
        <div className="app-card">
          <h2>My tickets</h2>
          {tickets.length === 0 ? <p className="muted" style={{ textAlign: "center", padding: "26px 0" }}>No tickets yet. If something isn&apos;t working, tell us on the left.</p> : (
            <div style={{ overflowX: "auto" }}><table className="mon-table">
              <thead><tr><th>#</th><th>Subject</th><th>Status</th><th>Updated</th></tr></thead>
              <tbody>{tickets.map((t) => { const s = businessStatus(String(t.status), String(t.last_from)); return (
                <tr key={String(t.id)}><td className="muted">{String(t.number)}</td><td><Link href={`/app/help/${t.id}`}><b>{String(t.subject)}</b></Link></td>
                  <td><span className={`badge ${s.tone}`}>{s.label}</span></td><td className="muted">{fmtDate(t.updated_at)}</td></tr>
              ); })}</tbody>
            </table></div>
          )}
          {planNote && me.role === "owner" && <div className="m5-note" style={{ marginTop: 14 }}>{planNote}</div>}
        </div>
      </div>
    </>
  );
}
