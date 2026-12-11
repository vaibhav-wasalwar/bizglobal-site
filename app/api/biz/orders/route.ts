import { NextResponse } from "next/server";
import { apiBusiness } from "@/lib/biz";
import { createOrder, ordersWithItems } from "@/lib/orders";
import { fail, handler, ok, s } from "@/lib/api";

export async function GET(req: Request) {
  const ctx = await apiBusiness("pos", "orders");
  if (!ctx) return fail("Please sign in again.", 401);
  const all = new URL(req.url).searchParams.get("all") === "1";
  return NextResponse.json({ orders: await ordersWithItems(ctx.biz.id, all) });
}

// POS "Send to kitchen"
export const POST = handler(async (body) => {
  const ctx = await apiBusiness("pos", "orders");
  if (!ctx) return fail("Please sign in again.", 401);
  const r = await createOrder(ctx.biz.id, {
    items: body.items as never, table: s(body.table_name, 30), name: s(body.name, 60), phone: s(body.phone, 30), note: s(body.note, 300),
    source: "pos", status: "preparing",
  });
  return r.error ? fail(r.error) : ok(r);
});
