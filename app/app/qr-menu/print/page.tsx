import Link from "next/link";
import { requireSql } from "@/lib/db";
import { bizId, requireModule } from "@/lib/biz";
import { qrDataUrl, siteOrigin } from "@/lib/qr";
import { standeeSize } from "@/lib/standee";
import { loadStandee } from "@/lib/standee-db";
import StandeeSheet from "@/components/StandeeSheet";
import { PrintButton } from "../ui";

export const metadata = { title: "Print QR codes" };

/** A printable sheet with one branded standee per table (plus the counter QR). */
export default async function PrintQrs({ searchParams }: { searchParams: Promise<{ size?: string }> }) {
  const id = await bizId();
  const [{ biz }, tables, origin, { s, logo }, { size: sz }] = await Promise.all([
    requireModule("qr_menu"),
    requireSql()`SELECT name FROM dining_tables WHERE business_id = ${id} ORDER BY length(name), name`,
    siteOrigin(),
    loadStandee(id),
    searchParams,
  ]);
  const size = standeeSize(sz);
  const base = `${origin}/m/${biz.feedback_slug}`;
  const ordering = (biz as unknown as { menu_ordering?: boolean }).menu_ordering !== false;
  const cards = await Promise.all(["", ...tables.map((t) => String(t.name))].map(async (name) => ({
    key: name || "counter",
    label: name ? (/^\d+$/.test(name) ? `Table ${name}` : name) : "Counter / takeaway",
    qr: await qrDataUrl(name ? `${base}?t=${encodeURIComponent(name)}` : base, 800),
  })));
  return (
    <>
      <div className="app-top">
        <div><h1>Print QR codes</h1><p className="muted" style={{ margin: 0 }}>{cards.length} standees. Print on A4 (turn off &quot;Headers and footers&quot;, turn on &quot;Background graphics&quot;), cut along the lines and place one on each table.</p></div>
        <div style={{ display: "flex", gap: 10 }}><Link className="app-btn" href="/app/qr-menu?tab=tables">Back</Link><PrintButton /></div>
      </div>
      <StandeeSheet kind="menu" size={size} path="/app/qr-menu/print" s={s} name={biz.name} logo={logo} cards={cards} filename={`${biz.feedback_slug}-menu-qr-${size}.pdf`}
        sub={ordering ? "Scan to see the menu and order from your table" : undefined} />
    </>
  );
}
