import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { fmtDate, inr, todayIST } from "@/lib/biz";
import { canView, requirePerm } from "@/lib/team";
import { cycleLabel, dueState, modeLabel, shortDay } from "@/lib/subscriptions";
import { statusLabel, statusTone } from "../../businesses/data";
import { askedCycle, askedPromo, canTouchPayments } from "../data";
import { recordPayment, voidPayment } from "../actions";
import PaymentForm from "./PaymentForm";

export const metadata = { title: "Business payments" };
type R = Record<string, unknown>;

export default async function BusinessPaymentsPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ me, perms }, { id }] = await Promise.all([requirePerm("payments"), params]);
  const bid = Number(id);
  if (!Number.isInteger(bid) || bid <= 0 || !(await canTouchPayments(me, perms, bid))) notFound();
  const sql = requireSql();
  const [[b], plans, history] = await Promise.all([
    sql`SELECT b.id, b.name, b.city, b.status, b.plan_id, b.team_notes, b.created_at, b.trial_ends_on::text AS trial,
               s.cycle, s.price, s.period_start::text AS ps, s.period_end::text AS pe,
               am.name AS am_name, sb.name AS sold_name, l.source AS lead_source, p.name AS plan_name
        FROM businesses b LEFT JOIN subscriptions s ON s.business_id = b.id LEFT JOIN users am ON am.id = b.account_manager_id
        LEFT JOIN users sb ON sb.id = b.sold_by LEFT JOIN leads l ON l.id = b.lead_id LEFT JOIN plans p ON p.id = b.plan_id
        WHERE b.id = ${bid}` as Promise<R[]>,
    sql`SELECT id, name, price_monthly, price_yearly FROM plans WHERE active ORDER BY sort` as Promise<R[]>,
    sql`SELECT p.*, p.paid_on::text AS paid, p.period_start::text AS s, p.period_end::text AS e, pl.name AS plan_name
        FROM payments p LEFT JOIN plans pl ON pl.id = p.plan_id WHERE p.business_id = ${bid} ORDER BY p.created_at DESC` as Promise<R[]>,
  ]);
  if (!b) notFound();
  const today = todayIST();
  const status = String(b.status);
  const due = dueState(status, (b.trial as string) || null, (b.pe as string) || null, today);
  const cycle = b.cycle ? String(b.cycle) : askedCycle(b.team_notes);
  const promo = askedPromo(b.team_notes);
  const canRecord = perms.record_payment === "yes";
  const canVoid = canRecord && ["full", "all"].includes(perms.payments);

  return (
    <>
      <div className="app-top">
        <div>
          <p style={{ margin: "0 0 4px" }}><Link href="/team/payments" className="muted">← Plans & payments</Link></p>
          <h1>{String(b.name)} <span className={`badge ${status === "trial" || status === "active" ? due.tone : statusTone(status)}`} style={{ verticalAlign: "middle" }}>{status === "active" && due.kind === "paid" ? "Active" : status === "trial" || status === "active" ? due.label : statusLabel(status)}</span></h1>
          <p className="muted" style={{ margin: 0 }}>{String(b.plan_name ?? "No plan")} · {cycleLabel(cycle).toLowerCase()} · {status === "trial" ? `trial ends ${shortDay(String(b.trial ?? ""))}` : b.pe ? `paid up to ${shortDay(String(b.pe))}` : "no payment yet"} · account manager {String(b.am_name ?? "not set")}</p>
        </div>
        {canView(perms, "businesses") && <Link href={`/team/businesses/${bid}`} className="app-btn">Business page</Link>}
      </div>

      <div className="biz-two">
        <div className="app-card">
          <h2>Record payment</h2>
          {!canRecord ? <p className="muted">Your role can see payments but can&apos;t record them. Ask a manager.</p>
            : status === "cancelled" ? <p className="muted">This business is cancelled. Set it back to Trial or Active on its business page first.</p>
            : <PaymentForm action={recordPayment} businessId={bid} status={status} paidUntil={(b.pe as string) || null} today={today}
                plans={plans.map((p) => ({ id: Number(p.id), name: String(p.name), price_monthly: Number(p.price_monthly), price_yearly: Number(p.price_yearly) }))}
                planId={b.plan_id == null ? null : Number(b.plan_id)} cycle={cycle} canDiscount={perms.discount === "yes"} />}
        </div>

        <div style={{ display: "grid", gap: 18 }}>
          <div className="app-card">
            <h2>Subscription</h2>
            <table><tbody>
              <tr><td>Plan</td><td><b>{String(b.plan_name ?? "Not set")}</b></td></tr>
              <tr><td>Billing</td><td>{cycleLabel(cycle)}{b.price != null ? ` · ${inr(Number(b.price))}` : ""}{!b.cycle && status === "trial" ? <span className="muted"> (asked at signup)</span> : null}</td></tr>
              <tr><td>Status</td><td><span className={`badge ${statusTone(status)}`}>{statusLabel(status)}</span> {due.kind !== "paid" && due.kind !== "trial" ? <span className="muted">{due.label}</span> : null}</td></tr>
              <tr><td>Current period</td><td>{b.pe ? `${shortDay(String(b.ps))} → ${shortDay(String(b.pe))}` : status === "trial" ? `Free trial until ${shortDay(String(b.trial ?? ""))}` : "–"}</td></tr>
              <tr><td>Promo asked at signup</td><td>{promo || "—"}</td></tr>
              <tr><td>Sold by</td><td>{String(b.sold_name ?? (b.lead_source === "signup" ? "Website signup" : "Not recorded"))}</td></tr>
              <tr><td>Customer since</td><td>{fmtDate(b.created_at)}</td></tr>
            </tbody></table>
          </div>

          <div className="app-card">
            <h2>Payment history</h2>
            {history.length === 0 ? <p className="muted" style={{ textAlign: "center", padding: "18px 0" }}>No payments yet. The first payment ends the trial.</p> : (
              <div className="mon-scroll"><table className="mon-table">
                <thead><tr><th>Receipt</th><th>Period</th><th>Mode</th><th>Amount</th><th>By</th></tr></thead>
                <tbody>{history.map((p) => {
                  const isVoid = p.status === "void";
                  return (
                    <tr key={String(p.id)}>
                      <td><b>{String(p.receipt_no)}</b> {isVoid && <span className="badge r">void</span>}<br /><span className="muted" style={{ fontSize: 12.5 }}>{String(p.plan_name ?? "")} · {cycleLabel(String(p.cycle)).toLowerCase()}</span></td>
                      <td className="muted">{shortDay(String(p.s))} → {shortDay(String(p.e))}<br /><span style={{ fontSize: 12.5 }}>paid {shortDay(String(p.paid))}</span></td>
                      <td>{modeLabel(String(p.mode))}{p.reference ? <><br /><span className="muted" style={{ fontSize: 12.5 }}>{String(p.reference)}</span></> : null}</td>
                      <td>{isVoid ? <s className="muted">{inr(Number(p.amount))}</s> : <b>{inr(Number(p.amount))}</b>}{Number(p.discount) > 0 && <><br /><span className="muted" style={{ fontSize: 12.5 }}>−{inr(Number(p.discount))} discount</span></>}</td>
                      <td className="muted">{String(p.recorded_by_name)}{isVoid && <><br /><span style={{ fontSize: 12.5 }}>Void by {String(p.voided_by_name)}: {String(p.void_reason)}</span></>}</td>
                    </tr>
                  );
                })}</tbody>
              </table></div>
            )}
            {canVoid && history.some((p) => p.status === "recorded") && (
              <details style={{ marginTop: 12 }}>
                <summary className="muted" style={{ cursor: "pointer", fontSize: 14 }}>Void a wrong entry…</summary>
                <ActionForm action={voidPayment} submit="Void payment" busyText="Voiding…">
                  <label>Payment<select name="payment_id">{history.filter((p) => p.status === "recorded").map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.receipt_no)} · {inr(Number(p.amount))} · {shortDay(String(p.paid))}</option>)}</select></label>
                  <label>Why? (shows in the audit log)<input name="reason" maxLength={300} placeholder="e.g. entered twice, cheque bounced" /></label>
                </ActionForm>
              </details>
            )}
            <p className="muted" style={{ fontSize: 13, margin: "10px 0 0" }}>Payments are never deleted. A wrong entry is voided with a reason.</p>
          </div>
        </div>
      </div>
    </>
  );
}
