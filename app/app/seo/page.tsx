import { ConfirmButton } from "../qr-menu/ui";
import ActionForm from "@/components/ActionForm";
import CopyButton from "@/components/CopyButton";
import { requireSql } from "@/lib/db";
import { bizId, requireBusiness, fmtDate } from "@/lib/biz";
import { seedKeywords } from "@/lib/seo";
import { addKeyword, deleteContent, deleteKeyword, generateContent, saveContent, saveProfile, applyDescription } from "./actions";

export const metadata = { title: "Keywords & SEO" };
type R = Record<string, string | number | Date | null>;
const KINDS: Record<string, string> = { google_post: "Google post", faq: "FAQs", description: "Profile description" };

export default async function Seo({ searchParams }: { searchParams: Promise<{ kind?: string; topic?: string; text?: string }> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  const sql = requireSql();
  const [{ me }, [b], keywords, content] = (await Promise.all([
    requireBusiness(),
    sql`SELECT category, description, city, google_review_url, (SELECT max(created_at) FROM seo_content WHERE business_id = ${id} AND kind = 'google_post') AS last_post,
           (SELECT count(*) FROM google_reviews WHERE business_id = ${id} AND reply = '')::int AS unreplied FROM businesses WHERE id = ${id}`,
    sql`SELECT id, keyword FROM keywords WHERE business_id = ${id} ORDER BY id`,
    sql`SELECT * FROM seo_content WHERE business_id = ${id} ORDER BY created_at DESC LIMIT 30`,
  ])) as [Awaited<ReturnType<typeof requireBusiness>>, R[], R[], R[]];
  const desc = String(b.description || "").toLowerCase();
  const have = new Set(keywords.map((k) => String(k.keyword)));
  const suggestions = seedKeywords(String(b.category || ""), String(b.city || "")).filter((k) => !have.has(k)).slice(0, 16);
  const inProfile = keywords.filter((k) => desc.includes(String(k.keyword))).length;
  const missing = keywords.filter((k) => !desc.includes(String(k.keyword))).map((k) => String(k.keyword));
  const recentPost = b.last_post instanceof Date && Date.now() - b.last_post.getTime() < 7 * 864e5;
  const checks: [boolean, string, string][] = [
    [!!b.category, "Business category set", "Set it under Google profile basics"],
    [String(b.description || "").length >= 250, "Description is 250+ characters", `${String(b.description || "").length} of 750 characters now`],
    [keywords.length >= 5, "5 or more keywords picked", `${keywords.length} so far`],
    [inProfile >= 3, "3+ keywords used in your description", `${inProfile} used`],
    [!!b.google_review_url, "Google review link added", "Add it in Business settings"],
    [recentPost, "A Google post written this week", "Write one with Write for me"],
    [Number(b.unreplied) === 0, "Every review has a reply", `${b.unreplied} waiting in Google auto-reply`],
  ];
  const score = Math.round((checks.filter((c) => c[0]).length / checks.length) * 100);
  return (
    <>
      <div className="app-top"><div><h1>Keywords &amp; SEO</h1><p className="muted" style={{ margin: 0 }}>Pick the words people search for, use them in your Google profile, and post regularly. Everything here is ready to copy into Google Business Profile.</p></div></div>
      <div className="app-card" style={{ marginBottom: 18 }}>
        <div className="app-top" style={{ marginBottom: 6 }}><h2 style={{ margin: 0 }}>Profile health</h2><span className={`badge ${score >= 80 ? "g" : score >= 50 ? "" : "r"}`}>{score}%</span></div>
        <ul className="seo-checks">{checks.map(([ok, l, hint]) => <li key={l} className={ok ? "ok" : ""}><span>{ok ? "✓" : "○"}</span> {l}{!ok && <span className="muted"> · {hint}</span>}</li>)}</ul>
      </div>
      <div className="app-two">
        <div style={{ display: "grid", gap: 18 }}>
          <div className="app-card">
            <h2>Your keywords ({keywords.length}) {keywords.length > 0 && <span className="badge g" style={{ marginLeft: 6 }}>{inProfile} in your description</span>}</h2>
            <form action={addKeyword} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input name="keyword" placeholder="e.g. hair spa in pune (comma for several)" maxLength={400} />
              <button className="app-btn sm pri">Add</button>
            </form>
            <div className="chips">
              {keywords.map((k) => (
                <form key={String(k.id)} action={deleteKeyword} style={{ display: "inline" }}>
                  <input type="hidden" name="id" value={String(k.id)} />
                  <button className={desc.includes(String(k.keyword)) ? "on" : ""} title={desc.includes(String(k.keyword)) ? "Used in your description · click to remove" : "Not in your description yet · click to remove"}>{String(k.keyword)} ✕</button>
                </form>
              ))}
              {keywords.length === 0 && <span className="muted">No keywords yet. Add some or pick from the ideas below.</span>}
            </div>
            {suggestions.length > 0 && (
              <>
                <p className="muted" style={{ margin: "14px 0 8px", fontSize: 13.5 }}>Ideas{b.category ? ` for ${b.category}` : " (set your category below for better ideas)"}:</p>
                <div className="chips">
                  {suggestions.map((k) => (
                    <form key={k} action={addKeyword} style={{ display: "inline" }}><input type="hidden" name="keyword" value={k} /><button>＋ {k}</button></form>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="app-card">
            <h2>Google profile basics</h2>
            <ActionForm action={saveProfile} submit="Save" resetOnSuccess={false}>
              <label>Business category<input name="category" defaultValue={String(b.category || "")} placeholder="Salon, restaurant, clinic, gym…" maxLength={80} /></label>
              {missing.length > 0 && <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Not in your description yet: {missing.slice(0, 8).join(", ")}</p>}
              <label>Profile description (up to 750 characters)<textarea name="description" rows={5} maxLength={750} defaultValue={String(b.description || "")} /></label>
            </ActionForm>
          </div>
        </div>
        <div style={{ display: "grid", gap: 18, alignContent: "start" }}>
          <div className="app-card">
            <h2>Write for me</h2>
            <form action={generateContent} className="form" style={{ gap: 10 }}>
              <label>Topic (optional)<input name="topic" placeholder="Diwali offer, new service…" defaultValue={sp.topic || ""} maxLength={120} /></label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {Object.entries(KINDS).map(([k, l]) => <button key={k} name="kind" value={k} className={`app-btn sm${sp.kind === k ? " pri" : ""}`}>{l}</button>)}
              </div>
            </form>
            {sp.text && (
              <form action={saveContent} className="form" style={{ gap: 8, marginTop: 14 }}>
                <input type="hidden" name="kind" value={sp.kind || "google_post"} />
                <input type="hidden" name="title" value={sp.topic || KINDS[sp.kind || "google_post"]} />
                <textarea name="body" rows={8} defaultValue={sp.text} key={sp.text} />
                <div style={{ display: "flex", gap: 8 }}>
                  <CopyButton text={sp.text} />
                  <button className="app-btn sm pri">Save</button>
                  {sp.kind === "description" && me.role === "owner" && <button className="app-btn sm" formAction={applyDescription}>Use as my description</button>}
                </div>
              </form>
            )}
          </div>
          <div className="app-card">
            <h2>Saved ({content.length})</h2>
            {content.length === 0 && <p className="muted">Nothing saved yet.</p>}
            <ul className="attn">{content.map((c) => (
              <li key={String(c.id)}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span><b>{KINDS[String(c.kind)]}</b>{c.title ? ` · ${c.title}` : ""} <span className="muted" style={{ fontSize: 13 }}>· {fmtDate(c.created_at)}</span></span>
                  <span style={{ display: "flex", gap: 6 }}><CopyButton text={String(c.body)} />
                    <form action={deleteContent}><input type="hidden" name="id" value={String(c.id)} /><ConfirmButton label="✕" confirmLabel="Delete?" /></form></span>
                </div>
                <div className="muted" style={{ whiteSpace: "pre-wrap", marginTop: 6, fontSize: 14 }}>{String(c.body)}</div>
              </li>
            ))}</ul>
          </div>
        </div>
      </div>
    </>
  );
}
