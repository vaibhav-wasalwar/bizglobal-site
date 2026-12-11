import { apiBusiness, monthIST } from "@/lib/biz";
import { requireSql } from "@/lib/db";
import { fail } from "@/lib/api";
import { csv } from "@/lib/csv";

export async function GET(req: Request) {
  const ctx = await apiBusiness("accounts");
  if (!ctx) return fail("Please sign in again.", 401);
  const m = new URL(req.url).searchParams.get("month") || "";
  const month = /^\d{4}-\d{2}$/.test(m) ? m : monthIST();
  const rows = await requireSql()`SELECT to_char(date, 'YYYY-MM-DD') AS date, category, vendor, amount, gst_amount, payment_mode, note
    FROM expenses WHERE business_id = ${ctx.biz.id} AND to_char(date, 'YYYY-MM') = ${month} ORDER BY date`;
  return csv(`expenses-${month}.csv`, [["date", "category", "vendor", "amount", "gst", "mode", "note"],
    ...rows.map((r) => [r.date, r.category, r.vendor, r.amount, r.gst_amount, r.payment_mode, r.note])]);
}
