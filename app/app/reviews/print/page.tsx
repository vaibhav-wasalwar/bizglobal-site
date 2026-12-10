import Link from "next/link";
import { requireBusiness } from "@/lib/biz";
import { qrDataUrl, siteOrigin } from "@/lib/qr";
import { PrintButton } from "../../qr-menu/ui";

export const metadata = { title: "Print review QR" };

/** A4 sheet of "Rate us" cards with the review QR (4 per page). */
export default async function PrintReviewQr() {
  const [{ biz }, origin] = await Promise.all([requireBusiness(), siteOrigin()]);
  const link = `${origin}/f/${biz.feedback_slug}`;
  const qr = await qrDataUrl(link, 800);
  const local = /localhost|127\.0\.0\.1/.test(origin);
  return (
    <>
      <div className="app-top">
        <div><h1>Print review QR</h1><p className="muted" style={{ margin: 0 }}>Print on A4, cut along the lines and keep one on each table or the counter.</p></div>
        <div style={{ display: "flex", gap: 10 }}><Link className="app-btn" href="/app/reviews">Back</Link><PrintButton /></div>
      </div>
      {local && (
        <div className="app-card" style={{ borderLeft: "4px solid #f2b233", marginBottom: 14 }}>
          <b>This QR points to {origin}, which only works on this computer.</b>
          <p className="muted" style={{ margin: "6px 0 0" }}>Print it after the site is live (set NEXT_PUBLIC_SITE_URL to your real address), otherwise phones can&apos;t open it.</p>
        </div>
      )}
      <div className="print-area qr-print" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="qr-print-card">
            <b className="qp-biz">{biz.name}</b>
            <b className="qp-table" style={{ color: "#f2b233", letterSpacing: 2 }}>★★★★★</b>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="" />
            <b style={{ fontSize: "1.15rem" }}>Loved your visit? Rate us!</b>
            <span>Scan, tap the stars. Takes 5 seconds.</span>
          </div>
        ))}
      </div>
    </>
  );
}
