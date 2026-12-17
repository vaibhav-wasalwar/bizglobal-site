"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { inr, todayIST } from "@/lib/biz";
import { audit, canEdit, requireTeam } from "@/lib/team";
import { addDays, cycleLabel, isCycle, isMode, modeLabel, nextPeriodStart, periodEnd, planPrice, shortDay } from "@/lib/subscriptions";
import type { ActionState } from "@/app/app/actions";
import { canTouchPayments } from "./data";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

/**
 * Record money received from a business. Ends the trial (status → active), sets the paid-up period,
 * makes a receipt number, closes the business's lead as won and writes the audit log.
 */
export async function recordPayment(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, perms } = await requireTeam();
  if (perms.record_payment !== "yes") return { error: "Your role can't record payments. Ask a manager." };
  const bid = Number(str(f, "business_id"));
  if (!(bid > 0) || !(await canTouchPayments(me, perms, bid))) return { error: "This business isn't one of yours." };
  const planId = Number(str(f, "plan_id"));
  const cycle = str(f, "cycle");
  const mode = str(f, "mode");
  const amount = Math.round(Number(str(f, "amount").replace(/[₹,\s]/g, "")));
  const paidOn = str(f, "paid_on", 10);
  const reference = str(f, "reference", 120);
  const note = str(f, "note", 1000);
  if (!isCycle(cycle)) return { error: "Choose monthly or yearly." };
  if (!isMode(mode)) return { error: "Choose how they paid." };
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Enter the amount received." };
  if (!isDay(paidOn)) return { error: "Enter the date they paid." };
  if (paidOn > todayIST()) return { error: "The payment date can't be in the future." };
  if (mode !== "cash" && !reference) return { error: "Enter the UPI / UTR / cheque number so the payment can be matched later." };

  const sql = requireSql();
  const [[plan], [biz]] = await Promise.all([
    sql`SELECT id, name, price_monthly, price_yearly FROM plans WHERE id = ${planId}`,
    sql`SELECT b.id, b.name, b.status, b.lead_id, s.period_end::text AS paid_until FROM businesses b LEFT JOIN subscriptions s ON s.business_id = b.id WHERE b.id = ${bid}`,
  ]);
  if (!plan) return { error: "Choose a plan." };
  if (!biz) return { error: "Business not found." };
  const list = planPrice(plan, cycle);
  if (amount > list * 3) return { error: `That's much more than the plan price (${inr(list)}). Please check the amount.` };
  const discount = Math.max(0, list - amount);
  if (discount > 0 && perms.discount !== "yes") return { error: `The amount is ${inr(discount)} less than the plan price (${inr(list)}). Only someone with the "discount" right can accept less.` };

  const start = nextPeriodStart(paidOn, (biz.paid_until as string) || null, String(biz.status));
  const end = periodEnd(start, cycle);
  const wasTrial = biz.status === "trial";
  const [pay] = await sql`
    INSERT INTO payments (business_id, plan_id, cycle, list_price, discount, amount, mode, reference, paid_on, period_start, period_end, note, recorded_by, recorded_by_name)
    VALUES (${bid}, ${plan.id}, ${cycle}, ${list}, ${discount}, ${amount}, ${mode}, ${reference}, ${paidOn}, ${start}, ${end}, ${note}, ${me.id}, ${me.name})
    RETURNING id, receipt_no`;
  await sql.transaction([
    sql`INSERT INTO subscriptions (business_id, plan_id, cycle, price, period_start, period_end, updated_at)
        VALUES (${bid}, ${plan.id}, ${cycle}, ${amount}, ${start}, ${end}, now())
        ON CONFLICT (business_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, cycle = EXCLUDED.cycle, price = EXCLUDED.price,
          period_start = EXCLUDED.period_start, period_end = EXCLUDED.period_end, updated_at = now()`,
    sql`UPDATE businesses SET status = 'active', plan_id = ${plan.id} WHERE id = ${bid}`,
  ]);
  if (biz.lead_id) {
    const [lead] = await sql`UPDATE leads SET stage = 'won', lost_reason = '', next_follow_up = NULL, updated_at = now()
                             WHERE id = ${biz.lead_id} AND stage <> 'won' RETURNING id`;
    await sql`INSERT INTO lead_activities (lead_id, actor_id, actor_name, kind, body)
              VALUES (${biz.lead_id}, ${me.id}, ${me.name}, 'system', ${`Payment ${pay.receipt_no}: ${inr(amount)} by ${modeLabel(mode)} for ${plan.name} (${cycle})${lead ? " · marked Won" : ""}`})`;
  }
  await audit(me, "payments", "Recorded payment", String(biz.name),
    `${pay.receipt_no} · ${inr(amount)} ${modeLabel(mode)}${reference ? ` ${reference}` : ""} · ${plan.name} ${cycle}${discount ? ` · discount ${inr(discount)}` : ""} · ${start} → ${end}${wasTrial ? " · trial ended" : ""}`,
    { business_id: bid, payment_id: Number(pay.id), amount });
  revalidatePath("/team/payments");
  return { ok: true, message: `Saved receipt ${pay.receipt_no}. ${biz.name} is ${wasTrial ? "now Active" : "Active"} on ${plan.name} (${cycleLabel(cycle).toLowerCase()}), paid up to ${shortDay(end)}.` };
}

/**
 * Cancel a wrong payment entry. The row stays (status void) and the paid-up date goes back to
 * what the remaining payments cover.
 */
export async function voidPayment(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, perms } = await requireTeam();
  if (perms.record_payment !== "yes" || !["full", "all"].includes(perms.payments)) return { error: "Only a manager or the super admin can void a payment." };
  const id = Number(str(f, "payment_id"));
  const reason = str(f, "reason", 300);
  if (reason.length < 4) return { error: "Write why this payment is being voided." };
  const sql = requireSql();
  const [p] = await sql`UPDATE payments SET status = 'void', void_reason = ${reason}, voided_by_name = ${me.name}, voided_at = now()
                        WHERE id = ${id} AND status = 'recorded' RETURNING business_id, receipt_no, amount`;
  if (!p) return { error: "Payment not found or already void." };
  const [last] = await sql`SELECT plan_id, cycle, amount, period_start::text AS s, period_end::text AS e FROM payments
                           WHERE business_id = ${p.business_id} AND status = 'recorded' ORDER BY period_end DESC, id DESC LIMIT 1`;
  if (last) {
    await sql`UPDATE subscriptions SET plan_id = ${last.plan_id}, cycle = ${last.cycle}, price = ${last.amount}, period_start = ${last.s}, period_end = ${last.e}, updated_at = now()
              WHERE business_id = ${p.business_id}`;
  } else {
    // No payment left: back to how it was before the first payment (a trial that has ended).
    await sql.transaction([
      sql`DELETE FROM subscriptions WHERE business_id = ${p.business_id}`,
      sql`UPDATE businesses SET status = 'trial', trial_ends_on = least(coalesce(trial_ends_on, ${todayIST()}::date), ${addDays(todayIST(), -1)}::date) WHERE id = ${p.business_id} AND status = 'active'`,
    ]);
  }
  const [b] = await sql`SELECT name FROM businesses WHERE id = ${p.business_id}`;
  await audit(me, "payments", "Voided payment", String(b?.name ?? ""), `${p.receipt_no} · ${inr(p.amount)} · ${reason}`, { business_id: Number(p.business_id), payment_id: id });
  revalidatePath("/team/payments");
  return { ok: true, message: `${p.receipt_no} is void.${last ? "" : " No payments left, so the business is back on an ended trial."}` };
}

/** Change a plan's prices (only roles with full access to Plans & payments). */
export async function savePlan(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, perms } = await requireTeam();
  if (perms.payments !== "full" || !canEdit(perms, "payments")) return { error: "Only the super admin can change plan prices." };
  const id = Number(str(f, "plan_id"));
  const monthly = Math.round(Number(str(f, "price_monthly")));
  const yearly = Math.round(Number(str(f, "price_yearly")));
  if (!(monthly > 0) || !(yearly > 0) || monthly > 1_000_000 || yearly > 10_000_000) return { error: "Enter both prices in ₹." };
  const sql = requireSql();
  const [old] = await sql`SELECT name, price_monthly, price_yearly FROM plans WHERE id = ${id}`;
  if (!old) return { error: "Plan not found." };
  await sql`UPDATE plans SET price_monthly = ${monthly}, price_yearly = ${yearly} WHERE id = ${id}`;
  await audit(me, "payments", "Changed plan price", String(old.name),
    `${inr(old.price_monthly)}/month → ${inr(monthly)}, ${inr(old.price_yearly)}/year → ${inr(yearly)}`, { plan_id: id });
  revalidatePath("/team/payments");
  revalidatePath("/");
  return { ok: true, message: `${old.name} saved. New price applies to new payments; the website shows it too.` };
}
