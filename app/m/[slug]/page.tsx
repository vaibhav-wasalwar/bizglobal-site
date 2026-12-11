import { notFound } from "next/navigation";
import { getSql } from "@/lib/db";
import GuestMenu from "./GuestMenu";

export const dynamic = "force-dynamic";

export default async function MenuPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> }) {
  const { slug } = await params;
  const { t } = await searchParams;
  const sql = getSql();
  if (!sql) notFound();
  const [b] = await sql`SELECT id, name, city, menu_ordering, menu_show_prices, menu_footer FROM businesses WHERE feedback_slug = ${slug}
    AND NOT EXISTS (SELECT 1 FROM business_modules m WHERE m.business_id = businesses.id AND m.module = 'qr_menu' AND NOT m.enabled)`;
  if (!b) notFound();
  const [categories, items] = await Promise.all([
    sql`SELECT id, name FROM menu_categories WHERE business_id = ${b.id} ORDER BY sort, name`,
    sql`SELECT id, category_id, name, description, price, veg, egg, image_url, bestseller, available FROM menu_items WHERE business_id = ${b.id} AND on_menu ORDER BY sort, name`,
  ]);
  return (
    <GuestMenu slug={slug} table={String(t || "").slice(0, 30)} business={{ name: String(b.name), city: String(b.city || ""), ordering: !!b.menu_ordering, prices: !!b.menu_show_prices, footer: String(b.menu_footer || "") }}
      categories={categories.map((c) => ({ id: Number(c.id), name: String(c.name) }))}
      items={items.map((i) => ({ id: Number(i.id), category_id: i.category_id ? Number(i.category_id) : null, name: String(i.name), description: String(i.description || ""),
        price: Number(i.price), veg: !!i.veg, egg: !!i.egg, image: String(i.image_url || ""), bestseller: !!i.bestseller, available: !!i.available }))} />
  );
}
