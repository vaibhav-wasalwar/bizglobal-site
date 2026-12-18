import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { inr, openBusiness, todayIST } from "@/lib/biz";
import { cycleLabel, dueState, modeLabel, shortDay } from "@/lib/subscriptions";
import { razorpayReady } from "@/lib/razorpay";
import { waLink } from "@/lib/content";
import PayPlan from "@/components/PayPlan";

export const metadata = { title: "Plan & billing" };

/** Owner's plan page: current plan, paid-up date, pay or renew online (Razorpay), and past receipts. Opens even when the trial is over. */
export default async function BillingPage() {
  const { me, biz } = await openBusiness();
  if (me.role !== "owner") redirect("/app");
  const sql = requireSql();
  const [plans, [sub], pays] = await Promise.all([
    sql`SELECT slug, name, price_monthly, price_yearly FROM plans WHERE active ORDER BY sort, id`,
    sql`SELECT s.cycle, s.price, s.period_end::text AS paid_until, p.slug, p.name FROM businesses b
        LEFT JOIN subscriptions s ON s.business_id = b.id LEFT JOIN plans p ON p.id = coalesce(s.plan_id, b.plan_id) WHERE b.id = ${biz.id}`,
    sql`SELECT receipt_no, amount, mode, cycle, paid_on::text AS paid_on, period_start::text AS ps, period_end::text AS pe, pl.name AS plan
        FROM payments y LEFT JOIN plans pl ON pl.id = y.plan_id
        WHERE y.business_id = ${biz.id} AND y.status = 'recorded' ORDER BY y.id DESC LIMIT 24`,
  ]);
  const due = dueState(biz.status, biz.trial_ends_on ? String(biz.trial_ends_on).slice(0, 10) : null, sub?.paid_until ?? null, todayIST());
  const active = biz.status === "active";

  return (
    <>
      <div className="app-top"><div><h1>Plan &amp; billing</h1></div></div>
      <div className="app-card" style={{ maxWidth: 720 }}>
        <h3 style={{ marginTop: 0 }}>{sub?.name ? `${sub.name} plan` : "No plan chosen yet"}{active && sub?.cycle ? ` · ${cycleLabel(sub.cycle).toLowerCase()}` : ""}</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          {biz.status === "trial" ? (biz.trial_ends_on ? `Free trial till ${shortDay(String(biz.trial_ends_on).slice(0, 10))}. ` : "Free trial. ") : null}
          {active && sub?.paid_until ? `Paid up to ${shortDay(sub.paid_until)}. ` : null}
          {due.kind !== "paid" && due.kind !== "trial" ? due.label + "." : null}
        </p>
        {biz.status === "cancelled" ? (
          <a className="app-btn pri" href={waLink(`Hi! I want to open my BizGlobal account for ${biz.name} again.`)} target="_blank" rel="noreferrer">Message us on WhatsApp</a>
        ) : razorpayReady() ? (
          <PayPlan plans={plans as never} current={sub?.slug} currentCycle={sub?.cycle} label={active ? "Renew ·" : "Pay"} />
        ) : (
          <p className="muted">Online payment is coming soon. <a href={waLink(`Hi! I want to pay for my BizGlobal plan for ${biz.name}.`)} target="_blank" rel="noreferrer">Message us on WhatsApp</a> to pay.</p>
        )}
        {active && razorpayReady() && <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>Paying early adds the new month or year after your current paid-up date, so you don&apos;t lose any days.</p>}
      </div>

      <div className="app-card" style={{ maxWidth: 720 }}>
        <h3 style={{ marginTop: 0 }}>Receipts</h3>
        {pays.length === 0 ? <p className="muted">No payments yet.</p> : (
          <div style={{ overflowX: "auto" }}><table className="mon-table" style={{ width: "100%" }}>
            <thead><tr><th>Receipt</th><th>Paid on</th><th>Plan</th><th>Covers</th><th>Paid by</th><th style={{ textAlign: "right" }}>Amount</th></tr></thead>
            <tbody>
              {pays.map((p) => (
                <tr key={p.receipt_no}>
                  <td>{p.receipt_no}</td><td>{shortDay(p.paid_on)}</td><td>{p.plan ?? "–"} · {cycleLabel(p.cycle).toLowerCase()}</td>
                  <td>{shortDay(p.ps)} – {shortDay(p.pe)}</td><td>{modeLabel(p.mode)}</td><td style={{ textAlign: "right" }}>{inr(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
