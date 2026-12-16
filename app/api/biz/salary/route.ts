import { apiBusiness, monthIST } from "@/lib/biz";
import { payroll } from "@/lib/payroll";
import { fail } from "@/lib/api";
import { csv } from "@/lib/csv";
import { canSeePrivate } from "@/lib/staff";

export async function GET(req: Request) {
  const ctx = await apiBusiness("salary");
  if (!ctx) return fail("Please sign in again.", 401);
  if (!(await canSeePrivate(ctx.me))) return fail("Only the owner, or people they allow, can see salaries.", 403);
  const m = new URL(req.url).searchParams.get("month") || "";
  const month = /^\d{4}-\d{2}$/.test(m) ? m : monthIST();
  const { rows } = await payroll(ctx.biz.id, month);
  return csv(`salary-${month}.csv`, [["name", "role", "monthly", "present", "half", "leave", "absent", "paid_days", "earned", "advance", "paid", "paid_on"],
    ...rows.map((r) => [r.name, r.role, r.monthly, r.present, r.half, r.leave, r.absent, r.paid_days, r.earned, r.advance, r.paid?.amount ?? "", r.paid?.paid_on ?? ""])]);
}
