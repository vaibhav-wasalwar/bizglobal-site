import { NextResponse } from "next/server";
import { apiBusiness } from "@/lib/biz";
import { requireSql } from "@/lib/db";
import { fail } from "@/lib/api";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiBusiness();
  if (!ctx) return fail("Please sign in again.", 401);
  const { id } = await params;
  const sql = requireSql();
  const [bill] = await sql`SELECT * FROM bills WHERE id = ${Number(id)} AND business_id = ${ctx.biz.id}`;
  if (!bill) return fail("Bill not found.", 404);
  const items = await sql`SELECT name, price, qty, gst_rate FROM bill_items WHERE bill_id = ${bill.id} ORDER BY id`;
  const b = ctx.biz;
  return NextResponse.json({ bill, items, business: { name: b.name, address: b.address, city: b.city, phone: b.phone, gstin: b.gstin, gst_inclusive: b.gst_inclusive } });
}
