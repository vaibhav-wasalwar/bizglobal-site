import { NextResponse } from "next/server";
import { requireSql } from "@/lib/db";
import { createOrder } from "@/lib/orders";
import { fail, ok } from "@/lib/api";

async function bizBySlug(slug: string) {
  const sql = requireSql();
  const [b] = await sql`SELECT id, name, city, menu_ordering, menu_show_prices FROM businesses WHERE feedback_slug = ${slug}
    AND NOT EXISTS (SELECT 1 FROM business_modules m WHERE m.business_id = businesses.id AND m.module = 'qr_menu' AND NOT m.enabled)`; // team can switch the QR menu off
  return b;
}

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const b = await bizBySlug((await params).slug);
  if (!b) return fail("This menu isn't available.", 404);
  const sql = requireSql();
  const [categories, items] = await Promise.all([
    sql`SELECT id, name FROM menu_categories WHERE business_id = ${b.id} ORDER BY sort, name`,
    sql`SELECT id, category_id, name, description, price, veg, egg, image_url, bestseller, available FROM menu_items WHERE business_id = ${b.id} AND on_menu ORDER BY sort, name`,
  ]);
  return NextResponse.json({ business: { name: b.name, city: b.city, ordering: b.menu_ordering }, categories,
    items: b.menu_show_prices ? items : items.map(({ price: _p, ...i }) => i) });
}

// Place an order from the table (no login). Prices come from the database.
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const b = await bizBySlug((await params).slug);
    if (!b) return fail("This menu isn't available.", 404);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.website) return ok({ order_id: 0, total: 0 }); // honeypot
    if (!b.menu_ordering) return fail("Ordering from the table is turned off. Please order at the counter.", 403);
    const r = await createOrder(Number(b.id), {
      items: ((body.items as { id: number; qty: number }[]) || []).map((i) => ({ id: Number(i.id), qty: Number(i.qty) })),
      table: String(body.table || ""), name: String(body.name || ""), phone: String(body.phone || ""), note: String(body.note || ""),
      source: "qr", status: "new", publicOnly: true,
    });
    return r.error ? fail(r.error) : ok(r);
  } catch (e) {
    console.error("[public order]", (e as Error).message);
    return fail("Could not place your order. Please ask the staff.", 500);
  }
}
