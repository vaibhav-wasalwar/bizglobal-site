import { qrDataUrl, siteOrigin } from "@/lib/qr";
import Link from "next/link";
import ReviewCards from "./ReviewCards";
import { requireSql } from "@/lib/db";
import { bizId, requireModule } from "@/lib/biz";
import { feedbackPath } from "@/lib/public-link";

type R = Record<string, string | number | boolean | Date | null>;

export default async function Reviews() {
  const id = await bizId();
  const sql = requireSql();
  const [{ biz }, rows, [sum]] = await Promise.all([requireModule("reviews"), sql`SELECT * FROM feedback WHERE business_id = ${id} ORDER BY resolved, created_at DESC LIMIT 300` as Promise<R[]>,
    sql`SELECT count(*) AS total, coalesce(avg(rating), 0) AS average FROM feedback WHERE business_id = ${id}` as Promise<R[]>]);
  const link = `${await siteOrigin()}${feedbackPath(biz)}`;
  const qr = await qrDataUrl(link);
  return (
    <>
      <div className="app-top"><div><h1>Reviews &amp; feedback</h1><p className="muted" style={{ margin: 0 }}>4–5 stars go straight to your Google review page. 1–3 stars are saved here and open a WhatsApp chat with you.</p></div></div>
      <div className="app-two">
        <div className="app-card" style={{ textAlign: "center" }}>
          <h2>Your feedback page</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Feedback QR code" width={200} height={200} style={{ margin: "8px auto 14px", background: "#fff", padding: 10, borderRadius: 12 }} />
          <p className="muted" style={{ fontSize: 13.5, wordBreak: "break-all" }}>{link}</p>
          <div className="btn-row" style={{ justifyContent: "center" }}>
            <a className="app-btn pri" href={feedbackPath(biz)} target="_blank" rel="noopener">Open feedback screen</a>
            <Link className="app-btn" href="/app/reviews/print">Print QR cards</Link>
            <Link className="app-btn" href="/app/qr-standee">Design standee</Link>
            <a className="app-btn" href={qr} download="review-qr.png">Download QR</a>
          </div>
          {!biz.google_review_url && <p className="muted" style={{ fontSize: 13.5, marginTop: 14 }}>Add your Google review link or Place ID in <Link href="/app/settings" style={{ textDecoration: "underline" }}>settings</Link> so 4–5 star customers are sent there.</p>}
          {!biz.review_whatsapp && <p className="muted" style={{ fontSize: 13.5, marginTop: 8 }}>Add your WhatsApp number in <Link href="/app/settings" style={{ textDecoration: "underline" }}>settings</Link> so 1–3 star customers can chat with you.</p>}
        </div>
        <ReviewCards rows={rows} total={Number(sum.total)} average={Number(sum.average)} />
      </div>
    </>
  );
}
