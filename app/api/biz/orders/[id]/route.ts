import { apiBusiness } from "@/lib/biz";
import { requireSql } from "@/lib/db";
import { ORDER_STATUSES } from "@/lib/orders";
import { fail, ok } from "@/lib/api";

// POST {status}: move an order along the kitchen board. Billed orders never change.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiBusiness("pos", "orders");
  if (!ctx) return fail("Please sign in again.", 401);
  const { id } = await params;
  const { status } = (await req.json().catch(() => ({}))) as { status?: string };
  if (!(ORDER_STATUSES as readonly string[]).includes(String(status))) return fail("Unknown status.");
  const sql = requireSql();
  const [o] = await sql`UPDATE orders SET status = ${status} WHERE id = ${Number(id)} AND business_id = ${ctx.biz.id} AND status <> 'billed' RETURNING id`;
  return o ? ok() : fail("Order not found.", 404);
}
