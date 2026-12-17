import { apiModule } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { requireSql } from "@/lib/db";
import { ORDER_STATUSES } from "@/lib/orders";
import { fail, ok } from "@/lib/api";

// POST {status}: move an order along the kitchen board. Billed orders never change.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiModule("full", "orders", "pos");
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const { status } = (await req.json().catch(() => ({}))) as { status?: string };
  if (!(ORDER_STATUSES as readonly string[]).includes(String(status))) return fail("Unknown status.");
  const sql = requireSql();
  const [o] = await sql`UPDATE orders SET status = ${status} WHERE id = ${Number(id)} AND business_id = ${ctx.biz.id} AND status <> 'billed' RETURNING id, table_name`;
  if (!o) return fail("Order not found.", 404);
  if (status === "cancelled") logActivity(ctx.me, "orders", `Cancelled order ${o.id}${o.table_name ? ` (${o.table_name})` : ""}`);
  return ok();
}
