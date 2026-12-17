"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireModule, todayIST } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { payroll } from "@/lib/payroll";
import { canEditPrivate } from "@/lib/staff";
import { notice } from "@/lib/portal";
import { monthName, rupees } from "@/lib/portal-text";
import type { ActionState } from "../actions";

const okMonth = (m: string) => /^\d{4}-\d{2}$/.test(m);
const num = (f: FormData, k: string) => Math.max(0, Math.round(Number(f.get(k)) || 0));

export async function addAdvance(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("salary", "full");
  if (!(await canEditPrivate(me))) return { error: "Only the owner, or people they allow, can do this." };
  const month = String(f.get("month"));
  const amount = num(f, "amount");
  if (!okMonth(month) || !amount) return { error: "Pick a staff member and enter an amount." };
  const r = await requireSql()`INSERT INTO salary_advances (business_id, staff_id, month, amount, note)
    SELECT ${biz.id}, id, ${month}, ${amount}, ${String(f.get("note") || "").slice(0, 200)} FROM staff WHERE id = ${Number(f.get("staff_id"))} AND business_id = ${biz.id} RETURNING (SELECT name FROM staff WHERE id = staff_id) AS name`;
  if (!r.length) return { error: "Pick a staff member." };
  revalidatePath("/app", "layout");
  logActivity(me, "salary", `Gave ${r[0].name} an advance of ₹${amount}`);
  return { ok: true, message: `Advance of ₹${amount} recorded.` };
}

export async function deleteAdvance(f: FormData) {
  const { me, biz } = await requireModule("salary", "full");
  if (!(await canEditPrivate(me))) return;
  const [x] = await requireSql()`DELETE FROM salary_advances WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING amount`;
  if (x) logActivity(me, "salary", `Deleted an advance of ₹${Number(x.amount)}`);
  revalidatePath("/app", "layout");
}

export async function paySalary(f: FormData) {
  const { me, biz } = await requireModule("salary", "full");
  if (!(await canEditPrivate(me))) return;
  const month = String(f.get("month"));
  if (!okMonth(month)) return;
  const staffId = Number(f.get("staff_id"));
  const row = (await payroll(biz.id, month)).rows.find((r) => r.id === staffId);
  if (!row) return;
  const bonus = num(f, "bonus"), deductions = num(f, "deductions");
  const mode = ["cash", "upi", "bank", "card"].includes(String(f.get("mode"))) ? String(f.get("mode")) : "cash";
  const amount = Math.max(0, row.earned + bonus - deductions - row.advance);
  await requireSql()`INSERT INTO salary_payments (business_id, staff_id, month, gross, bonus, deductions, advances, amount, mode, paid_on)
    VALUES (${biz.id}, ${staffId}, ${month}, ${row.earned}, ${bonus}, ${deductions}, ${row.advance}, ${amount}, ${mode}, ${todayIST()}::date)
    ON CONFLICT (staff_id, month) DO UPDATE SET gross = excluded.gross, bonus = excluded.bonus, deductions = excluded.deductions,
      advances = excluded.advances, amount = excluded.amount, mode = excluded.mode, paid_on = excluded.paid_on`;
  logActivity(me, "salary", `Paid ${row.name} salary for ${monthName(month)}: ${rupees(amount)}`);
  await notice(biz.id, staffId, "receipt", "Salary slip ready", `${monthName(month)}, ${rupees(amount)}`, `/staff/salary/${month}`);
  revalidatePath("/app", "layout");
}

export async function undoPay(f: FormData) {
  const { me, biz } = await requireModule("salary", "full");
  if (!(await canEditPrivate(me))) return;
  const [x] = await requireSql()`DELETE FROM salary_payments WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING amount, month`;
  if (x) logActivity(me, "salary", `Undid a salary payment of ${rupees(Number(x.amount))} for ${monthName(String(x.month))}`);
  revalidatePath("/app", "layout");
}
