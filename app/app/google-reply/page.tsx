import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import CopyButton from "@/components/CopyButton";
import Modal from "@/components/Modal";
import { ConfirmButton } from "../qr-menu/ui";
import { requireSql } from "@/lib/db";
import { bizId, fmtDate, requireModule } from "@/lib/biz";
import { ensureReplyColumns, gbpConfigured, listLocations, type Loc } from "@/lib/gbp";
import { aiConfigured } from "@/lib/reply-ai";
import { addReview, chooseLocation, deleteReview, disconnectGoogle, postToGoogle, saveReply, saveReplySettings, suggest, syncNow } from "./actions";

export const metadata = { title: "Google auto-reply" };
type Ctx = Awaited<ReturnType<typeof requireModule>>;
type R = Record<string, string | number | boolean | Date | null>;
type SP = { show?: string; g?: string; n?: string; r?: string; pick?: string };

const NOTES: Record<string, [string, string]> = {
  connected: ["ok", "Google connected. Now choose your business location."],
  located: ["ok", "Location saved and reviews synced."],
  disconnected: ["ok", "Google disconnected. Your reviews here are kept."],
  posted: ["ok", "Reply posted on Google."],
  suggested: ["ok", "Reply written. Change anything you like, then copy it to Google or post it."],
  postfail: ["err", "Couldn't post on Google, so the reply was saved here only. Try again, or copy it to Google."],
  syncfail: ["err", "Couldn't reach Google. Check the connection and try again."],
  denied: ["err", "Google access wasn't allowed."], expired: ["err", "That sign-in link expired. Please connect again."],
  failed: ["err", "Google sign-in failed. Please try again."], norefresh: ["err", "Google didn't give lasting access. Remove BizGlobal from your Google account's third-party access and connect again."],
  badloc: ["err", "That location isn't on your Google account."], empty: ["err", "Write a reply first."],
};
const pill = (n: number) => (n >= 4 ? "g" : n === 3 ? "" : "r");
const SOURCE: Record<string, string> = { auto: "auto-reply", manual: "your reply", google: "replied on Google", draft: "AI draft · check it, then post" };

export default async function GoogleReply({ searchParams }: { searchParams: Promise<SP> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams, ensureReplyColumns()]);
  const sql = requireSql();
  const [{ me, biz }, [s], reviews] = (await Promise.all([
    requireModule("google"),
    // Creates the settings row on first visit and returns it, in one round trip.
    sql`WITH ins AS (INSERT INTO google_settings (business_id) VALUES (${id}) ON CONFLICT DO NOTHING RETURNING *)
        SELECT * FROM ins UNION ALL SELECT * FROM google_settings WHERE business_id = ${id}`,
    sql`SELECT * FROM google_reviews WHERE business_id = ${id} ORDER BY (reply = '') DESC, coalesce(review_time, created_at) DESC LIMIT 300`,
  ])) as [Ctx, R[], R[]];
  const configured = gbpConfigured();
  const linked = configured && !!s.refresh_token;
  const located = linked && !!s.location_name;
  let locs: Loc[] = [], locErr = "";
  const picking = linked && me.role === "owner" && (!!sp.pick || (!located && sp.g === "connected"));
  if (picking) {
    try { locs = await listLocations(String(s.refresh_token)); } catch (e) { locErr = (e as Error).message; }
  }
  const needs = (r: R) => !r.reply || (!!r.review_id && !r.posted); // no reply yet, or a draft not on Google yet
  const waiting = reviews.filter(needs).length;
  const avg = reviews.length ? reviews.reduce((a, r) => a + Number(r.rating), 0) / reviews.length : 0;
  const replied = reviews.length ? Math.round(((reviews.length - waiting) / reviews.length) * 100) : 0;
  const shown = sp.show === "waiting" ? reviews.filter(needs) : sp.show === "low" ? reviews.filter((r) => Number(r.rating) <= 3) : reviews;
  const note = sp.g === "synced" ? ["ok", `Synced ${sp.n || 0} reviews from Google${Number(sp.r) ? `, ${sp.r} auto-replies posted` : ""}.`] : NOTES[sp.g || ""];

  return (
    <>
      <div className="app-top"><div><h1>Google auto-reply</h1><p className="muted" style={{ margin: 0 }}>Every new Google review gets a reply that fits its stars, written by AI. Replies to 1–2★ reviews wait for your OK.</p></div>
        {biz.google_review_url && <a className="app-btn" href={biz.google_review_url} target="_blank" rel="noopener">Open your Google reviews</a>}</div>
      {note && <div className={`msg ${note[0]}`} style={{ marginBottom: 14 }}>{note[1]}</div>}

      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Average rating</div><div className="v">{reviews.length ? avg.toFixed(1) : "—"}<span className="stars" style={{ fontSize: 16, marginLeft: 6 }}>★</span></div><div className="s">{reviews.length} reviews here</div></div>
        <div className="app-card stat"><div className="k">Need a reply</div><div className="v">{waiting}</div></div>
        <div className="app-card stat"><div className="k">Replied</div><div className="v">{replied}%</div></div>
        <div className="app-card stat"><div className="k">Google connection</div><div className="v" style={{ fontSize: 18 }}>{located ? "Connected" : linked ? "Pick location" : "Paste mode"}</div><div className="s">{located && s.last_sync ? `synced ${fmtDate(s.last_sync)}` : ""}</div></div>
      </div>

      <div className="app-card" style={{ marginBottom: 18 }}>
        {!configured ? (
          <p className="muted" style={{ margin: 0 }}><b>Paste mode.</b> To pull reviews in and post replies on Google by itself, BizGlobal needs a Google Cloud OAuth client (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server) and Google&apos;s approval for the Business Profile API. Until then, paste a review below and copy the reply to Google. Your templates and settings carry over.</p>
        ) : !linked ? (
          <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
            <p className="muted" style={{ margin: 0, flex: 1 }}>Connect your Google Business Profile to bring reviews in and post replies from here.</p>
            {me.role === "owner" ? <a className="app-btn pri" href="/api/google/connect">Connect Google Business Profile</a> : <span className="muted">Ask the owner to connect Google.</span>}
          </div>
        ) : (
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            {located ? <span className="badge g">Connected: {String(s.location_title)}</span> : <span className="badge">Choose your business location</span>}
            {located && <form action={syncNow}><button className="app-btn sm pri">Sync reviews now</button></form>}
            {me.role === "owner" && <Link className="app-btn sm" href="/app/google-reply?pick=1">{located ? "Change location" : "Choose location"}</Link>}
            {me.role === "owner" && <form action={disconnectGoogle}><ConfirmButton label="Disconnect" confirmLabel="Sure? Disconnect" /></form>}
            {s.last_error ? <span className="muted" style={{ color: "var(--a-erf)", fontSize: 13 }}>Last error: {String(s.last_error)}</span> : null}
          </div>
        )}
      </div>

      <div className="app-two">
        <div className="app-card">
          <h2>Reviews {waiting ? <span className="badge" style={{ marginLeft: 8 }}>{waiting} need a reply</span> : null}</h2>
          <div className="chips">
            {[["", `All (${reviews.length})`], ["waiting", `Need a reply (${waiting})`], ["low", "1–3★"]].map(([k, l]) => (
              <Link key={k} href={k ? `/app/google-reply?show=${k}` : "/app/google-reply"}><button className={(sp.show || "") === k ? "on" : ""}>{l}</button></Link>
            ))}
          </div>
          {shown.length === 0 && <p className="muted">{reviews.length ? "Nothing here." : located ? "No reviews yet. Press Sync reviews now." : "No reviews yet. Paste one on the right."}</p>}
          <ul className="attn">{shown.map((r) => (
            <li key={String(r.id)} id={`r${r.id}`}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <span><span className={`badge ${pill(Number(r.rating))}`}>{"★".repeat(Number(r.rating))}</span> <b>{String(r.reviewer || "Someone")}</b> <span className="muted" style={{ fontSize: 13 }}>· {fmtDate(r.review_time || r.created_at)}{r.review_id ? " · from Google" : ""}</span></span>
                {!r.review_id && <form action={deleteReview}><input type="hidden" name="id" value={String(r.id)} /><button className="linkbtn muted" title="Remove">remove</button></form>}
              </div>
              <p style={{ margin: "6px 0" }}>{r.comment ? String(r.comment) : <span className="muted">(no text)</span>}</p>
              <form action={saveReply} className="form" style={{ gap: 8, marginTop: 6 }}>
                <input type="hidden" name="id" value={String(r.id)} />
                <textarea name="reply" rows={4} defaultValue={String(r.reply || "")} placeholder="Your reply" key={String(r.reply)} />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  {r.review_id && located ? <button className="app-btn sm pri" formAction={postToGoogle}>{r.posted ? "Update on Google" : "Post reply on Google"}</button> : <button className="app-btn sm">Save reply</button>}
                  <button className="app-btn sm" formAction={suggest}>✨ Suggest</button>
                  {r.reply && !(r.review_id && located) ? <CopyButton text={String(r.reply)} label="Copy reply" /> : null}
                  {r.reply_source === "draft" ? <span className="badge" style={{ fontSize: 12 }}>{SOURCE.draft}</span>
                    : r.reply_source ? <span className="muted" style={{ fontSize: 12.5 }}>{SOURCE[String(r.reply_source)] || ""}{r.posted ? " · on Google ✓" : ""}</span> : null}
                </div>
              </form>
            </li>
          ))}</ul>
          {!biz.google_review_url && <p className="muted" style={{ fontSize: 13.5 }}>Tip: add your Google review link in <Link className="u" href="/app/settings">settings</Link> to open your reviews from here.</p>}
        </div>
        <div style={{ display: "grid", gap: 18, alignContent: "start" }}>
          <div className="app-card">
            <h2>Auto-reply settings</h2>
            <ActionForm action={saveReplySettings} submit="Save" resetOnSuccess={false}>
              <label className="check"><input type="checkbox" name="auto_reply" defaultChecked={!!s.auto_reply} /> Reply automatically{located ? " (new Google reviews, checked on every sync and by the scheduled job)" : " (as soon as a review is added)"}</label>
              <div style={{ display: "grid", gap: 6 }}>
                <b style={{ fontSize: 14 }}>Who writes the replies?</b>
                <label className="check"><input type="radio" name="reply_style" value="ai" defaultChecked={s.reply_style !== "template"} /> ✨ AI writes a fresh reply for each review, matching the stars and what they wrote</label>
                <label className="check"><input type="radio" name="reply_style" value="template" defaultChecked={s.reply_style === "template"} /> My fixed templates below</label>
              </div>
              <label className="check"><input type="checkbox" name="auto_low" defaultChecked={!!s.auto_low} /> Also post replies to 1–2★ reviews by themselves (off: a draft waits for you to check and post)</label>
              {!aiConfigured() && <p className="muted" style={{ margin: 0, fontSize: 13 }}>AI is off on the server (no GEMINI_API_KEY), so ready-made polite replies are used.</p>}
              <details>
                <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14 }}>My templates</summary>
                <p className="muted" style={{ fontSize: 13 }}>{"{name}"} becomes the reviewer&apos;s first name. With templates on, an empty box means AI writes a draft and you post it.</p>
                <div className="form" style={{ gap: 10 }}>
                  <label>5★ reply<textarea name="reply_5" rows={2} defaultValue={String(s.reply_5)} /></label>
                  <label>4★ reply<textarea name="reply_4" rows={2} defaultValue={String(s.reply_4)} /></label>
                  <label>3★ reply<textarea name="reply_3" rows={2} defaultValue={String(s.reply_3)} /></label>
                  <label>1–2★ reply<textarea name="reply_low" rows={2} defaultValue={String(s.reply_low)} /></label>
                </div>
              </details>
            </ActionForm>
          </div>
          <div className="app-card">
            <h2>✍ Draft a reply for a pasted review</h2>
            <ActionForm action={addReview} submit="Add and reply">
              <div className="row">
                <label>Reviewer name<input name="reviewer" maxLength={80} placeholder="Priya S" /></label>
                <label>Stars<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}</select></label>
              </div>
              <label>Review text<textarea name="comment" rows={3} maxLength={2000} /></label>
            </ActionForm>
          </div>
        </div>
      </div>

      {picking && (
        <Modal title="Choose your business location" close="/app/google-reply">
          {locErr ? <p className="msg err">{locErr}</p> : locs.length === 0 ? <p className="muted">No locations found on this Google account.</p> : (
            <ul className="attn">{locs.map((l) => (
              <li key={l.location} style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                <span><b>{l.title}</b><br /><span className="muted" style={{ fontSize: 13 }}>{l.address}</span></span>
                <form action={chooseLocation}><input type="hidden" name="account" value={l.account} /><input type="hidden" name="location" value={l.location} /><button className="app-btn sm pri">Use this</button></form>
              </li>
            ))}</ul>
          )}
        </Modal>
      )}
    </>
  );
}
