import { NextResponse } from "next/server";
import { apiModule, inr } from "@/lib/biz";
import { levelOf } from "@/lib/access";
import { logActivity } from "@/lib/activity";
import { requireSql } from "@/lib/db";
import { billForEdit, updateBill, type BillInput } from "@/lib/billing";
import { fail, ok } from "@/lib/api";

// GET: the bill for the receipt, or ?edit=1 for reopening it in the POS to add items.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiModule("view", "pos");
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (new URL(req.url).searchParams.get("edit")) {
    const r = await billForEdit(ctx.biz, Number(id));
    return r.error ? fail(r.error) : ok(r);
  }
  const sql = requireSql();
  const [bill] = await sql`SELECT * FROM bills WHERE id = ${Number(id)} AND business_id = ${ctx.biz.id}`;
  if (!bill) return fail("Bill not found.", 404);
  const items = await sql`SELECT name, price, qty, gst_rate FROM bill_items WHERE bill_id = ${bill.id} ORDER BY id`;
  const orders = await sql`SELECT id FROM orders WHERE bill_id = ${bill.id} AND business_id = ${ctx.biz.id} ORDER BY id`;
  const b = ctx.biz;
  return NextResponse.json({ bill, items, order_ids: orders.map((o) => Number(o.id)), business: { name: b.name, address: b.address, city: b.city, phone: b.phone, gstin: b.gstin, gst_inclusive: b.gst_inclusive } });
}

// POST: add/change items on a saved bill (same bill number). {preview:true} only works out totals.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = (await req.json().catch(() => ({}))) as BillInput & { preview?: boolean };
  const ctx = await apiModule(body.preview ? "view" : "full", "pos");
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  try {
    const [old] = body.preview ? [] : await requireSql()`SELECT total FROM bills WHERE id = ${Number(id)} AND business_id = ${ctx.biz.id}`;
    const r = await updateBill(ctx.biz, Number(id), body, levelOf(ctx.me, "discount") === "full");
    if (r.error) return fail(r.error);
    if (!body.preview && "bill_no" in r) logActivity(ctx.me, "pos", `Changed bill ${r.bill_no} (${inr(old?.total)} to ${inr(r.totals?.total)})`);
    return ok(r as Record<string, unknown>);
  } catch (e) {
    console.error("[api] bill update", (e as Error)?.message);
    return fail("Something went wrong. Please try again.", 500);
  }
}
