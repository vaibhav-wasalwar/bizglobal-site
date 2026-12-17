import { csv } from "@/lib/csv";
import { requireSql } from "@/lib/db";
import { audit, canView, requireTeam } from "@/lib/team";
import { modeLabel } from "@/lib/subscriptions";
import { paymentsOwnOnly } from "../data";

// CSV of all payments (void ones included, marked). Needs the "Export data" permission.
export async function GET() {
  const { me, perms } = await requireTeam();
  if (!canView(perms, "payments") || perms.export !== "yes") return new Response("Not allowed", { status: 403 });
  const own = paymentsOwnOnly(perms);
  const rows = (await requireSql()`
    SELECT p.receipt_no, p.paid_on::text AS paid_on, b.name AS business, pl.name AS plan, p.cycle, p.list_price, p.discount, p.amount, p.mode, p.reference,
           p.period_start::text AS ps, p.period_end::text AS pe, p.recorded_by_name, p.status, p.void_reason, p.note
    FROM payments p JOIN businesses b ON b.id = p.business_id LEFT JOIN plans pl ON pl.id = p.plan_id
    WHERE ${!own} OR b.account_manager_id = ${me.id ?? -1} OR b.sold_by = ${me.id ?? -1}
    ORDER BY p.paid_on DESC, p.id DESC`) as Record<string, unknown>[];
  await audit(me, "payments", "Exported data", "Payments", `${rows.length} rows, CSV`);
  return csv(`bizglobal-payments-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["Receipt", "Paid on", "Business", "Plan", "Cycle", "Plan price", "Discount", "Amount", "Mode", "Reference", "Period start", "Period end", "Recorded by", "Status", "Void reason", "Note"],
    ...rows.map((r) => [r.receipt_no, r.paid_on, r.business, r.plan, r.cycle, r.list_price, r.discount, r.amount, modeLabel(String(r.mode)), r.reference, r.ps, r.pe, r.recorded_by_name, r.status, r.void_reason, r.note]),
  ]);
}
