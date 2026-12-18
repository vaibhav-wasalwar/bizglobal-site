import { notFound, redirect } from "next/navigation";
import { getSql } from "@/lib/db";
import { openLink } from "@/lib/public-link";
import GuestMenu from "./GuestMenu";
import "./menu.css";
import { contrast, mix, standeePalette, type StandeeSettings } from "@/lib/standee";
import { planLock } from "@/lib/plan-lock";
import { orderOtpOn } from "@/lib/whatsapp";
import { loadStandee } from "@/lib/standee-db";
import { toJain, toSpice } from "@/lib/dish-info";

export const dynamic = "force-dynamic";

/** Page colours from the business's two brand colours (the same ones as on its QR standee). */
function guestTheme(s: StandeeSettings): Record<string, string> {
  const p = standeePalette(s);
  return {
    "--b-bg": p.bg, "--b-ink": p.ink, "--b-acc": p.accent, "--b-accink": p.accentInk,
    "--b-glow": mix(p.bg, p.accent, 0.3),
    "--b-bar": [p.accent, p.bg].find((c) => contrast(c, "#f6f6f8") >= 3) ?? "#1c1c22", // the underline must show on the light page
  };
}

export default async function MenuPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> }) {
  const { slug } = await params;
  const { t } = await searchParams;
  const sql = getSql();
  if (!sql) notFound();
  const link = await openLink(slug, String(t || ""));
  if (!link) notFound();
  if (link.moved) redirect(`/m/${link.moved}`);
  const [b] = await sql`SELECT id, name, city, menu_ordering, menu_show_prices, menu_footer, status, trial_ends_on::text AS trial_ends_on FROM businesses WHERE id = ${link.bizId}
    AND NOT EXISTS (SELECT 1 FROM business_modules m WHERE m.business_id = businesses.id AND m.module = 'qr_menu' AND NOT m.enabled)`;
  if (!b) notFound();
  const [categories, items, brand] = await Promise.all([
    sql`SELECT id, name FROM menu_categories WHERE business_id = ${b.id} ORDER BY sort, name`,
    sql`SELECT id, category_id, name, description, price, veg, egg, image_url, bestseller, available, spice, jain, ingredients FROM menu_items WHERE business_id = ${b.id} AND on_menu ORDER BY sort, name`,
    loadStandee(Number(b.id)),
  ]);
  return (
    <GuestMenu slug={slug} otp={orderOtpOn()} table={link.table} business={{ name: String(b.name), city: String(b.city || ""), ordering: !!b.menu_ordering && !planLock(b), prices: !!b.menu_show_prices, footer: String(b.menu_footer || ""),
      logo: brand.s.menu_logo ? brand.logo : "", plate: brand.s.plate }} theme={guestTheme(brand.s)}
      categories={categories.map((c) => ({ id: Number(c.id), name: String(c.name) }))}
      items={items.map((i) => ({ id: Number(i.id), category_id: i.category_id ? Number(i.category_id) : null, name: String(i.name), description: String(i.description || ""),
        price: Number(i.price), veg: !!i.veg, egg: !!i.egg, image: String(i.image_url || ""), bestseller: !!i.bestseller, available: !!i.available,
        spice: toSpice(i.spice), jain: toJain(i.jain), ingredients: String(i.ingredients || "") }))} />
  );
}
