import { apiModule, inr } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { requireSql } from "@/lib/db";
import { cancelBill } from "@/lib/billing";
import { fail, ok } from "@/lib/api";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiModule("full", "pos");
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const r = await cancelBill(ctx.biz, Number(id));
  if (r.error) return fail(r.error);
  const [b] = await requireSql()`SELECT bill_no, total FROM bills WHERE id = ${Number(id)} AND business_id = ${ctx.biz.id}`;
  if (b) logActivity(ctx.me, "pos", `Cancelled bill ${b.bill_no} (${inr(b.total)})`);
  return ok();
}
