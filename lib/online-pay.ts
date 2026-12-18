import { requireSql } from "./db";
import { inr, todayIST } from "./biz";
import { audit } from "./team";
import { cycleLabel, nextPeriodStart, periodEnd, shortDay } from "./subscriptions";

/**
 * Turns a Razorpay order that was paid into a BizGlobal payment, exactly like the team's
 * "Record payment": receipt, paid-up period, business Active on the plan, lead Won, audit log.
 * Safe to call twice for the same order (the browser and the webhook both call it): only the first call does anything.
 */
export async function applyOnlinePayment(orderId: string, paymentId: string, method = "") {
  const sql = requireSql();
  const [o] = await sql`
    UPDATE razorpay_orders SET status = 'paid', payment_id = ${paymentId}, method = ${method.slice(0, 40)}, paid_at = now()
    WHERE order_id = ${orderId} AND status = 'created'
    RETURNING business_id, plan_id, cycle, amount, list_price, user_id, user_name`;
  if (!o) {
    const [done] = await sql`SELECT p.receipt_no FROM razorpay_orders r LEFT JOIN payments p ON p.id = r.payment_row WHERE r.order_id = ${orderId}`;
    return { ok: !!done, already: true, receipt: (done?.receipt_no as string) ?? null };
  }
  const [[plan], [biz]] = await Promise.all([
    sql`SELECT id, name FROM plans WHERE id = ${o.plan_id}`,
    sql`SELECT b.id, b.name, b.status, b.lead_id, s.period_end::text AS paid_until FROM businesses b LEFT JOIN subscriptions s ON s.business_id = b.id WHERE b.id = ${o.business_id}`,
  ]);
  const paidOn = todayIST();
  const start = nextPeriodStart(paidOn, (biz?.paid_until as string) || null, String(biz?.status ?? "trial"));
  const end = periodEnd(start, String(o.cycle));
  const amount = Number(o.amount), list = Number(o.list_price);
  const [pay] = await sql`
    INSERT INTO payments (business_id, plan_id, cycle, list_price, discount, amount, mode, reference, paid_on, period_start, period_end, note, recorded_by, recorded_by_name)
    VALUES (${o.business_id}, ${o.plan_id}, ${o.cycle}, ${list}, ${Math.max(0, list - amount)}, ${amount}, 'razorpay', ${paymentId}, ${paidOn}, ${start}, ${end},
            ${`Paid online by ${o.user_name || "the owner"} · order ${orderId}${method ? ` · ${method}` : ""}`}, ${o.user_id}, 'Razorpay')
    RETURNING id, receipt_no`;
  await sql.transaction([
    sql`UPDATE razorpay_orders SET payment_row = ${pay.id} WHERE order_id = ${orderId}`,
    sql`INSERT INTO subscriptions (business_id, plan_id, cycle, price, period_start, period_end, updated_at)
        VALUES (${o.business_id}, ${o.plan_id}, ${o.cycle}, ${amount}, ${start}, ${end}, now())
        ON CONFLICT (business_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, cycle = EXCLUDED.cycle, price = EXCLUDED.price,
          period_start = EXCLUDED.period_start, period_end = EXCLUDED.period_end, updated_at = now()`,
    sql`UPDATE businesses SET status = 'active', plan_id = ${o.plan_id} WHERE id = ${o.business_id}`,
  ]);
  const what = `${inr(amount)} online (Razorpay ${paymentId}) for ${plan?.name ?? "plan"} ${o.cycle}`;
  if (biz?.lead_id) {
    const [lead] = await sql`UPDATE leads SET stage = 'won', lost_reason = '', next_follow_up = NULL, updated_at = now()
                             WHERE id = ${biz.lead_id} AND stage <> 'won' RETURNING id`;
    await sql`INSERT INTO lead_activities (lead_id, actor_name, kind, body)
              VALUES (${biz.lead_id}, 'Razorpay', 'system', ${`Payment ${pay.receipt_no}: ${what}${lead ? " · marked Won" : ""}`})`;
  }
  await audit(null, "payments", "Online payment received", String(biz?.name ?? ""),
    `${pay.receipt_no} · ${what} · ${start} → ${end}${biz?.status === "trial" ? " · trial ended" : ""}`,
    { business_id: Number(o.business_id), payment_id: Number(pay.id), amount, razorpay_order: orderId });
  return {
    ok: true, already: false, receipt: pay.receipt_no as string,
    message: `Payment received. ${biz?.name ?? "Your business"} is on ${plan?.name ?? "your plan"} (${cycleLabel(String(o.cycle)).toLowerCase()}), paid up to ${shortDay(end)}.`,
  };
}
