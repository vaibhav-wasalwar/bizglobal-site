import { NextResponse } from "next/server";
import { apiModule, inr, todayIST } from "@/lib/biz";
import { levelOf } from "@/lib/access";
import { logActivity } from "@/lib/activity";
import { saveBill, priceBill, type BillInput } from "@/lib/billing";
import { requireSql } from "@/lib/db";
import { fail, handler, ok } from "@/lib/api";

// POST: save a bill (or {preview:true} to only work out totals).
export const POST = handler(async (body) => {
  const ctx = await apiModule(body.preview ? "view" : "full", "pos");
  if (ctx instanceof Response) return ctx;
  const free = levelOf(ctx.me, "discount") === "full"; // any extra discount, and custom items
  if (body.preview) {
    const p = await priceBill(ctx.biz, body as BillInput, free);
    if (p.error) return fail(p.error);
    const { byRate: _ignored, ...totals } = p.totals!;
    void _ignored;
    const l = p.loyalty!;
    return ok({ totals, loyalty: { on: p.program!.on, mode: p.program!.mode, needed: p.program!.needed, pointValue: p.program!.pointValue,
      customer: p.customer ? String(p.customer.name || "") : null, balance: p.balance,
      stampsEarned: l.stampsEarned, pointsEarned: l.pointsEarned, pointsRedeemed: l.pointsRedeemed, redeemed: l.redeemed } });
  }
  const r = await saveBill(ctx.biz, ctx.me.id, body as BillInput, free);
  if (r.error) return fail(r.error);
  // The owner sees in the activity log who gave money off or typed their own price.
  const off = Math.max(0, Number(body.extra_discount) || 0), own = ((body as BillInput).items ?? []).filter((i) => !i.id).map((i) => `${String(i.name).slice(0, 40)} ${inr(i.price)}`);
  if (off || own.length) logActivity(ctx.me, "pos", `Bill ${r.bill_no}: ${[off && `${inr(off)} extra discount`, own.length && `custom items: ${own.slice(0, 5).join(", ")}`].filter(Boolean).join(", ")}`);
  return ok(r);
});

// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD (default today, India time)
export async function GET(req: Request) {
  const ctx = await apiModule("view", "pos");
  if (ctx instanceof Response) return ctx;
  const u = new URL(req.url);
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const from = re.test(u.searchParams.get("from") || "") ? u.searchParams.get("from")! : todayIST();
  const to = re.test(u.searchParams.get("to") || "") ? u.searchParams.get("to")! : from;
  const sql = requireSql();
  const bills = await sql`SELECT id, bill_no, customer_name, phone, table_name, total, gst, discount, payment_mode, status, created_at
    FROM bills WHERE business_id = ${ctx.biz.id}
      AND (created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from}::date AND ${to}::date
    ORDER BY created_at DESC LIMIT 1000`;
  const paid = bills.filter((b) => b.status === "paid");
  const byMode: Record<string, number> = {};
  for (const b of paid) byMode[b.payment_mode] = (byMode[b.payment_mode] || 0) + Number(b.total);
  const sum = (k: string) => Math.round(paid.reduce((s, b) => s + Number(b[k]), 0) * 100) / 100;
  return NextResponse.json({ bills, totals: { count: paid.length, total: sum("total"), gst: sum("gst"), discount: sum("discount"), byMode } });
}
