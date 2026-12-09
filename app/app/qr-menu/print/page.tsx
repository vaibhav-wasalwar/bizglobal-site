import Link from "next/link";
import { requireSql } from "@/lib/db";
import { bizId, requireBusiness } from "@/lib/biz";
import { qrDataUrl, siteOrigin } from "@/lib/qr";
import { PrintButton } from "../ui";

export const metadata = { title: "Print QR codes" };

/** A printable sheet with one card per table (plus the counter QR). */
export default async function PrintQrs() {
  const id = await bizId();
  const [{ biz }, tables, origin] = await Promise.all([
    requireBusiness(),
    requireSql()`SELECT name FROM dining_tables WHERE business_id = ${id} ORDER BY length(name), name`,
    siteOrigin(),
  ]);
  const base = `${origin}/m/${biz.feedback_slug}`;
  const b = { menu_ordering: (biz as unknown as { menu_ordering?: boolean }).menu_ordering !== false };
  const cards = await Promise.all(["", ...tables.map((t) => String(t.name))].map(async (name) => ({
    name, qr: await qrDataUrl(name ? `${base}?t=${encodeURIComponent(name)}` : base, 600),
  })));
  return (
    <>
      <div className="app-top">
        <div><h1>Print QR codes</h1><p className="muted" style={{ margin: 0 }}>{cards.length} cards. Print on A4, cut along the lines and place one on each table.</p></div>
        <div style={{ display: "flex", gap: 10 }}><Link className="app-btn" href="/app/qr-menu?tab=tables">Back</Link><PrintButton /></div>
      </div>
      <div className="print-area qr-print">
        {cards.map((c) => (
          <div key={c.name || "counter"} className="qr-print-card">
            <b className="qp-biz">{biz.name}</b>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.qr} alt="" />
            <b className="qp-table">{c.name || "Counter / takeaway"}</b>
            <span>{b?.menu_ordering ? "Scan to see the menu and order" : "Scan to see the menu"}</span>
          </div>
        ))}
      </div>
    </>
  );
}
