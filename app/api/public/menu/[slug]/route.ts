import { NextResponse } from "next/server";
import { requireSql } from "@/lib/db";
import { openLink } from "@/lib/public-link";
import { blockMessage, guestState, placeGuestOrder, tooManyWaiting } from "@/lib/guest-orders";
import { orderLines } from "@/lib/orders";
import { fail, ok } from "@/lib/api";
import { checkOtp, useOtp } from "@/lib/otp";
import { normalizePhone } from "@/lib/users";
import { orderOtpOn } from "@/lib/whatsapp";
import { planLock } from "@/lib/plan-lock";
import { shortSig } from "@/lib/session";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

async function bizByLink(key: string) {
  const sql = requireSql();
  const link = await openLink(key);
  if (!link) return null;
  const [b] = await sql`SELECT id, name, city, menu_ordering, menu_show_prices, status, trial_ends_on::text AS trial_ends_on FROM businesses WHERE id = ${link.bizId}
    AND NOT EXISTS (SELECT 1 FROM business_modules m WHERE m.business_id = businesses.id AND m.module = 'qr_menu' AND NOT m.enabled)`; // team can switch the QR menu off
  return b ? { id: b.id, name: b.name, city: b.city, menu_ordering: b.menu_ordering && !planLock(b), menu_show_prices: b.menu_show_prices, fixedTable: link.fixedTable ? link.table : "" } : null;
}

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const b = await bizByLink((await params).slug);
  if (!b) return fail("This menu isn't available.", 404);
  const sql = requireSql();
  const [categories, items] = await Promise.all([
    sql`SELECT id, name FROM menu_categories WHERE business_id = ${b.id} ORDER BY sort, name`,
    sql`SELECT id, category_id, name, description, price, veg, egg, image_url, bestseller, available, spice, jain, ingredients FROM menu_items WHERE business_id = ${b.id} AND on_menu ORDER BY sort, name`,
  ]);
  return NextResponse.json({ business: { name: b.name, city: b.city, ordering: b.menu_ordering }, categories,
    items: b.menu_show_prices ? items : items.map(({ price: _p, ...i }) => i) });
}

// Place an order from the table (no login). Prices come from the database.
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const b = await bizByLink((await params).slug);
    if (!b) return fail("This menu isn't available.", 404);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.website) return ok({ order_id: 0, total: 0 }); // honeypot
    if (!b.menu_ordering) return fail("Ordering from the table is turned off. Please order at the counter.", 403);
    if (!allow(`order:${b.id}:${ipOf(req.headers)}`, 40, 10)) return fail(TOO_MANY, 429); // one shared Wi-Fi can have many guests
    const name = String(body.name || "").trim();
    const phone = normalizePhone(String(body.phone || ""));
    if (name.length < 2) return fail("Please enter your name.");
    if (!phone) return fail("Please enter a valid 10-digit mobile number.");
    const otpOn = orderOtpOn();
    let otpId = 0;
    if (otpOn) {
      const code = String(body.code || "").trim();
      if (!/^\d{6}$/.test(code)) return fail("Please enter the 6-digit code sent to your phone.");
      const v = await checkOtp(phone, "order", code, false); // used up only when the order is really placed
      if (!v.ok) return fail(v.error!, 401);
      otpId = v.id!;
    }
    const bizId = Number(b.id);
    const table = b.fixedTable || String(body.table || "").trim().slice(0, 30);
    const st = await guestState(bizId, table, phone);
    if (st.block) return fail(blockMessage(st.block, otpOn), 409);
    if (!otpOn) {
      const full = await tooManyWaiting(bizId, table, phone);
      if (full) return fail(full, 429);
    }
    const choice = body.bill_choice === "join" || body.bill_choice === "separate" ? body.bill_choice : null;
    if (st.running && !choice) return NextResponse.json({ error: "Please choose one bill or a separate bill.", need_choice: true,
      ...(otpOn ? { running: { count: st.running.count, total: st.running.total } } : {}) }, { status: 409 });
    const l = await orderLines(bizId, ((body.items as { id: number; qty: number }[]) || []).map((i) => ({ id: Number(i.id), qty: Number(i.qty) })), true);
    if (l.error !== undefined) return fail(l.error);
    if (otpOn && !(await useOtp(otpId))) return fail("This code was already used. Please ask for a new one.", 401);
    const r = await placeGuestOrder(bizId, { table, name, phone, note: String(body.note || ""), lines: l.lines, total: l.total, join: choice === "join" });
    return r.block ? fail(blockMessage(r.block, otpOn), 409) : ok({ order_id: r.order_id, total: r.total, key: await shortSig(`order:${r.order_id}`) });
  } catch (e) {
    console.error("[public order]", (e as Error).message);
    return fail("Could not place your order. Please ask the staff.", 500);
  }
}
