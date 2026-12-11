import { qrDataUrl, siteOrigin } from "@/lib/qr";
import Link from "next/link";
import { resolveFeedback } from "../actions";
import { requireSql } from "@/lib/db";
import { fmtDate, bizId, requireBusiness } from "@/lib/biz";

type R = Record<string, string | number | boolean | Date | null>;

export default async function Reviews() {
  const id = await bizId();
  const sql = requireSql();
  const [{ biz }, rows] = await Promise.all([requireBusiness(), sql`SELECT * FROM feedback WHERE business_id = ${id} ORDER BY resolved, created_at DESC LIMIT 300` as Promise<R[]>]);
  const link = `${await siteOrigin()}/f/${biz.feedback_slug}`;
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
            <a className="app-btn pri" href={`/f/${biz.feedback_slug}`} target="_blank" rel="noopener">Open feedback screen</a>
            <Link className="app-btn" href="/app/reviews/print">Print QR cards</Link>
            <a className="app-btn" href={qr} download="review-qr.png">Download QR</a>
          </div>
          {!biz.google_review_url && <p className="muted" style={{ fontSize: 13.5, marginTop: 14 }}>Add your Google review link or Place ID in <Link href="/app/settings" style={{ textDecoration: "underline" }}>settings</Link> so 4–5 star customers are sent there.</p>}
          {!biz.review_whatsapp && <p className="muted" style={{ fontSize: 13.5, marginTop: 8 }}>Add your WhatsApp number in <Link href="/app/settings" style={{ textDecoration: "underline" }}>settings</Link> so 1–3 star customers can chat with you.</p>}
        </div>
        <div className="app-card" style={{ overflowX: "auto" }}>
          <h2>All feedback ({rows.length})</h2>
          <table>
            <thead><tr><th>Rating</th><th>Comment</th><th>From</th><th>When</th><th></th></tr></thead>
            <tbody>{rows.map((f) => (
              <tr key={String(f.id)} style={f.resolved ? { opacity: 0.55 } : undefined}>
                <td className="stars">{"★".repeat(Number(f.rating))}<span style={{ color: "var(--a-b4)" }}>{"★".repeat(5 - Number(f.rating))}</span></td>
                <td>{String(f.comment || "—")}</td>
                <td>{String(f.name || "")}{f.phone ? <><br /><span className="muted" style={{ fontSize: 13 }}>+{String(f.phone)}</span></> : null}</td>
                <td>{fmtDate(f.created_at)}</td>
                <td>{Number(f.rating) <= 3 && !f.resolved ? (
                  <form action={resolveFeedback}><input type="hidden" name="id" value={String(f.id)} /><button className="app-btn sm">Mark handled</button></form>
                ) : Number(f.rating) <= 3 ? <span className="badge g">Handled</span> : null}</td>
              </tr>
            ))}</tbody>
          </table>
          {rows.length === 0 && <p className="muted">No feedback yet. Put the QR code on your counter or open the feedback screen on a tablet.</p>}
        </div>
      </div>
    </>
  );
}
