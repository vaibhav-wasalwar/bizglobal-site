import { NextResponse } from "next/server";
import { apiModule } from "@/lib/biz";
import { levelOf } from "@/lib/access";
import { createOrder, ordersWithItems } from "@/lib/orders";
import { fail, handler, ok, s } from "@/lib/api";

export async function GET(req: Request) {
  const ctx = await apiModule("view", "orders", "pos");
  if (ctx instanceof Response) return ctx;
  const all = new URL(req.url).searchParams.get("all") === "1";
  return NextResponse.json({ orders: await ordersWithItems(ctx.biz.id, all) });
}

// POS "Send to kitchen"
export const POST = handler(async (body) => {
  const ctx = await apiModule("full", "orders", "pos");
  if (ctx instanceof Response) return ctx;
  const r = await createOrder(ctx.biz.id, {
    items: body.items as never, table: s(body.table_name, 30), name: s(body.name, 60), phone: s(body.phone, 30), note: s(body.note, 300),
    source: "pos", status: "preparing", custom: levelOf(ctx.me, "discount") === "full",
  });
  return r.error ? fail(r.error) : ok(r);
});
