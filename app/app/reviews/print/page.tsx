import Link from "next/link";
import { requireModule } from "@/lib/biz";
import { feedbackPath } from "@/lib/public-link";
import { qrDataUrl, siteOrigin } from "@/lib/qr";
import { STANDEE_SIZES, standeeSize } from "@/lib/standee";
import { loadStandee } from "@/lib/standee-db";
import StandeeSheet from "@/components/StandeeSheet";
import { PrintButton } from "../../qr-menu/ui";

export const metadata = { title: "Print review QR" };

/** A4 sheet of branded "review us" standees with the review QR. */
export default async function PrintReviewQr({ searchParams }: { searchParams: Promise<{ size?: string }> }) {
  const [{ biz }, origin, { size: sz }] = await Promise.all([requireModule("reviews"), siteOrigin(), searchParams]);
  const size = standeeSize(sz ?? "a5");
  const link = `${origin}${feedbackPath(biz)}`;
  const [qr, { s, logo }] = await Promise.all([qrDataUrl(link, 800), loadStandee(biz.id)]);
  const local = /localhost|127\.0\.0\.1/.test(origin);
  const cards = Array.from({ length: STANDEE_SIZES[size].perPage }, (_, i) => ({ key: String(i), qr }));
  return (
    <>
      <div className="app-top">
        <div><h1>Print review QR</h1><p className="muted" style={{ margin: 0 }}>Print on A4 (turn off &quot;Headers and footers&quot;, turn on &quot;Background graphics&quot;), cut along the lines and keep one on each table or the counter.</p></div>
        <div style={{ display: "flex", gap: 10 }}><Link className="app-btn" href="/app/reviews">Back</Link><PrintButton /></div>
      </div>
      {local && (
        <div className="app-card" style={{ borderLeft: "4px solid #f2b233", marginBottom: 14 }}>
          <b>This QR points to {origin}, which only works on this computer.</b>
          <p className="muted" style={{ margin: "6px 0 0" }}>Print it after the site is live (set NEXT_PUBLIC_SITE_URL to your real address), otherwise phones can&apos;t open it.</p>
        </div>
      )}
      <StandeeSheet kind="review" size={size} path="/app/reviews/print" s={s} name={biz.name} logo={logo} cards={cards} filename={`${biz.feedback_slug}-review-qr-${size}.pdf`} />
    </>
  );
}
