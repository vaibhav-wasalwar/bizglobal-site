import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import CopyButton from "@/components/CopyButton";
import { requireSql } from "@/lib/db";
import { bizId, requireBusiness, fmtDate } from "@/lib/biz";
import { addReview, deleteReview, saveReply, saveReplySettings, suggest } from "./actions";

export const metadata = { title: "Google auto-reply" };
type Ctx = Awaited<ReturnType<typeof requireBusiness>>;
type R = Record<string, string | number | boolean | Date | null>;

export default async function GoogleReply() {
  const id = await bizId();
  const sql = requireSql();
  const [{ biz }, [s], reviews] = (await Promise.all([
    requireBusiness(),
    // Creates the settings row on first visit and returns it, in one round trip.
    sql`WITH ins AS (INSERT INTO google_settings (business_id) VALUES (${id}) ON CONFLICT DO NOTHING RETURNING *)
        SELECT * FROM ins UNION ALL SELECT * FROM google_settings WHERE business_id = ${id}`,
    sql`SELECT * FROM google_reviews WHERE business_id = ${id} ORDER BY (reply = '') DESC, created_at DESC LIMIT 200`,
  ])) as [Ctx, R[], R[]];
  const waiting = reviews.filter((r) => !r.reply).length;
  return (
    <>
      <div className="app-top"><div><h1>Google auto-reply</h1><p className="muted" style={{ margin: 0 }}>Reply to every Google review in your tone. Paste a review, get a reply, copy it to Google.</p></div>
        {biz.google_review_url && <a className="app-btn" href={biz.google_review_url} target="_blank" rel="noopener">Open your Google reviews</a>}</div>
      <div className="app-two">
        <div style={{ display: "grid", gap: 18 }}>
          <div className="app-card">
            <h2>Add a review</h2>
            <ActionForm action={addReview} submit="Add and reply">
              <div className="row">
                <label>Reviewer name<input name="reviewer" maxLength={80} placeholder="Priya S" /></label>
                <label>Stars<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}</select></label>
              </div>
              <label>Review text<textarea name="comment" rows={3} maxLength={2000} /></label>
            </ActionForm>
          </div>
          <div className="app-card">
            <h2>Reply templates</h2>
            <p className="muted" style={{ marginTop: 0 }}>{"{name}"} becomes the reviewer&apos;s first name.</p>
            <ActionForm action={saveReplySettings} submit="Save" resetOnSuccess={false}>
              <label className="check"><input type="checkbox" name="auto_reply" defaultChecked={!!s.auto_reply} /> Auto-reply: write the reply as soon as a review is added</label>
              <label>5★ reply<textarea name="reply_5" rows={2} defaultValue={String(s.reply_5)} /></label>
              <label>4★ reply<textarea name="reply_4" rows={2} defaultValue={String(s.reply_4)} /></label>
              <label>3★ reply<textarea name="reply_3" rows={2} defaultValue={String(s.reply_3)} /></label>
              <label>1–2★ reply (empty = you reply yourself)<textarea name="reply_low" rows={2} defaultValue={String(s.reply_low)} /></label>
            </ActionForm>
          </div>
          <div className="app-card">
            <h2>Post replies to Google automatically</h2>
            <p className="muted" style={{ margin: 0 }}>To pull reviews in and post replies without copying, BizGlobal needs Google&apos;s approval for the Business Profile API (a Google Cloud OAuth client, plus Google&apos;s access approval for your project). Until then, paste reviews here and copy the reply to Google. Your templates and auto-reply settings carry over once it&apos;s connected.</p>
          </div>
        </div>
        <div className="app-card">
          <h2>Reviews ({reviews.length}){waiting ? <span className="badge" style={{ marginLeft: 8 }}>{waiting} need a reply</span> : null}</h2>
          {reviews.length === 0 && <p className="muted">No reviews yet. Paste one on the left.</p>}
          <ul className="attn">{reviews.map((r) => (
            <li key={String(r.id)}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span><span className="stars">{"★".repeat(Number(r.rating))}</span> <b>{String(r.reviewer || "Someone")}</b> <span className="muted" style={{ fontSize: 13 }}>· {fmtDate(r.created_at)}</span></span>
                <form action={deleteReview}><input type="hidden" name="id" value={String(r.id)} /><button className="linkbtn muted" title="Remove">remove</button></form>
              </div>
              {r.comment && <p style={{ margin: "6px 0" }}>{String(r.comment)}</p>}
              <form action={saveReply} className="form" style={{ gap: 8, marginTop: 6 }}>
                <input type="hidden" name="id" value={String(r.id)} />
                <textarea name="reply" rows={3} defaultValue={String(r.reply || "")} placeholder="Your reply" key={String(r.reply)} />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <button className="app-btn sm">Save reply</button>
                  <button className="app-btn sm" formAction={suggest}>Suggest</button>
                  {r.reply ? <CopyButton text={String(r.reply)} label="Copy reply" /> : null}
                  {r.reply_source ? <span className="muted" style={{ fontSize: 12.5 }}>{r.reply_source === "auto" ? "written for you" : "your reply"}</span> : null}
                </div>
              </form>
            </li>
          ))}</ul>
          {!biz.google_review_url && <p className="muted" style={{ fontSize: 13.5 }}>Tip: add your Google review link in <Link className="u" href="/app/settings">settings</Link> to open your reviews from here.</p>}
        </div>
      </div>
    </>
  );
}
