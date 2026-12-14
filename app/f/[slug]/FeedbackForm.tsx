"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { draftReview, moreKeywords, submitFeedback, type FeedbackState } from "./actions";

const LABELS = ["", "Very bad", "Not good", "Okay", "Good", "Loved it"];

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers / non-https: fall back to a hidden textarea.
    const t = document.createElement("textarea");
    t.value = text;
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.appendChild(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    return ok;
  }
}

/**
 * Review QR page. The guest taps stars and Gemini writes a review that matches the rating right away.
 * 5 random keywords for this business are shown; tapping them rewrites the review around them.
 * The guest can also edit the text, ask for a new review or get 5 new keywords.
 * 4–5 stars: text is copied, feedback saved, then the Google review page opens (guest pastes).
 * 1–3 stars: saved as a private alert, then WhatsApp opens a chat with the business with the text typed in.
 */
export default function FeedbackForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState<FeedbackState, FormData>(submitFeedback, {});
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [aiError, setAiError] = useState("");
  const [copied, setCopied] = useState(false);
  const [writing, startWriting] = useTransition();
  const [loadingWords, startLoadingWords] = useTransition();
  const reqId = useRef(0);
  const wordsId = useRef(0);
  const chipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const next = state.googleUrl || state.whatsappUrl;

  useEffect(() => {
    if (!state.done || !next) return;
    // Google: give the guest a moment to read "copied, just paste it".
    const t = setTimeout(() => { window.location.href = next; }, state.googleUrl ? 1800 : 300);
    return () => clearTimeout(t);
  }, [state.done, next, state.googleUrl]);

  useEffect(() => () => { if (chipTimer.current) clearTimeout(chipTimer.current); }, []);

  function write(n: number, opts: { keywords?: string[]; previous?: string; withKeywords?: boolean } = {}) {
    if (chipTimer.current) clearTimeout(chipTimer.current);
    const id = ++reqId.current;
    if (opts.withKeywords) wordsId.current++; // older keyword loads must not overwrite these
    const wid = wordsId.current;
    setAiError("");
    startWriting(async () => {
      const r = await draftReview(slug, n, { ...opts, shown: keywords });
      if (opts.withKeywords && r.keywords && wid === wordsId.current) setKeywords(r.keywords);
      if (id !== reqId.current) return; // a newer request won
      if (r.text) setText(r.text);
      else setAiError(r.error || "");
    });
  }

  function pick(n: number) {
    const moodChanged = (n >= 4) !== (rating >= 4) || !keywords.length;
    setRating(n);
    setCopied(false);
    if (moodChanged) {
      setPicked([]);
      write(n, { withKeywords: true });
    } else {
      write(n, { keywords: picked });
    }
  }

  // Tapping keywords rewrites the review shortly after the last tap.
  function toggleWord(w: string) {
    const nextPicked = picked.includes(w) ? picked.filter((p) => p !== w) : [...picked, w];
    setPicked(nextPicked);
    if (chipTimer.current) clearTimeout(chipTimer.current);
    chipTimer.current = setTimeout(() => write(rating, { keywords: nextPicked, previous: text }), 700);
  }

  function newWords() {
    const id = ++wordsId.current;
    startLoadingWords(async () => {
      const r = await moreKeywords(slug, rating, keywords);
      if (id !== wordsId.current) return;
      if (r.keywords) { setKeywords(r.keywords); setPicked([]); }
    });
  }

  if (state.done) {
    return (
      <div style={{ marginTop: 20 }}>
        <p style={{ fontSize: "1.2rem", fontWeight: 600 }}>Thank you for your feedback!</p>
        {state.googleUrl ? (
          <>
            <p className="muted">
              {copied ? "Your review is copied. " : ""}On the Google page, tap the review box, then long-press and choose <b>Paste</b>, pick {rating} stars and tap Post.
            </p>
            <p className="fb-input" style={{ textAlign: "left", background: "#f7f8fb", whiteSpace: "pre-wrap" }}>{text}</p>
            <div style={{ display: "grid", gap: 10 }}>
              <button type="button" className="btn btn-ghost" onClick={async () => setCopied(await copyText(text))}>
                {copied ? "Copied ✓ Copy again" : "Copy review"}
              </button>
              <a className="btn btn-primary" href={state.googleUrl}>Open Google review</a>
            </div>
          </>
        ) : state.whatsappUrl ? (
          <>
            <p className="muted">We&apos;re sorry. Opening WhatsApp so you can talk to us directly. If nothing happens, tap below.</p>
            <a className="btn btn-primary" href={state.whatsappUrl}>Open WhatsApp</a>
          </>
        ) : (
          <p className="muted">The owner reads every message and will work on it.</p>
        )}
      </div>
    );
  }

  const low = rating > 0 && rating <= 3;
  const high = rating >= 4;
  return (
    <form action={action} style={{ textAlign: "left" }}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="rating" value={rating || ""} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999 }} />
      <div className="fb-stars" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`}
            className={n <= rating ? "on" : ""} disabled={pending} onClick={() => pick(n)}>★</button>
        ))}
      </div>
      <p style={{ textAlign: "center", minHeight: 22, margin: "0 0 12px", fontWeight: 600 }}>{LABELS[rating]}</p>

      {rating > 0 && (
        <div style={{ display: "grid", gap: 10 }}>
          <label htmlFor="fb-text" style={{ fontSize: ".9rem", fontWeight: 600 }}>
            {high ? "Your review (edit it if you like)" : "Your message to the owner (edit it if you like)"}
          </label>
          <textarea id="fb-text" name="comment" rows={4} maxLength={1000} className="fb-input" value={text}
            placeholder={writing ? "Writing a review for you…" : high ? "Write your review" : "What went wrong?"}
            onChange={(e) => setText(e.target.value)} readOnly={writing && !text} />
          <div className="fb-kw-head">
            <span>{high ? "Tap what you liked" : "Tap what went wrong"}</span>
            <button type="button" className="fb-link" disabled={loadingWords || pending} onClick={newWords}>
              {loadingWords ? "Loading…" : "↻ New keywords"}
            </button>
          </div>
          <div className="fb-kw" aria-label="Keywords">
            {keywords.length === 0 && (writing || loadingWords) && <span className="muted" style={{ fontSize: ".85rem" }}>Loading keywords…</span>}
            {keywords.map((w) => (
              <button key={w} type="button" aria-pressed={picked.includes(w)} className={picked.includes(w) ? "on" : ""}
                disabled={pending} onClick={() => toggleWord(w)}>
                {picked.includes(w) ? "✓ " : ""}{w}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-ghost" disabled={writing || pending} onClick={() => write(rating, { keywords: picked, previous: text })}>
            {writing ? "Writing…" : "↻ Write a new review"}
          </button>
          {aiError && <p className="muted" style={{ margin: 0, fontSize: ".85rem" }}>{aiError}</p>}
          {low && (
            <>
              <input name="name" maxLength={120} placeholder="Your name (optional)" className="fb-input" />
              <input name="phone" inputMode="tel" maxLength={30} placeholder="Your WhatsApp number (optional)" className="fb-input" />
            </>
          )}
          {state.error && <p style={{ color: "#c0392b", margin: 0 }}>{state.error}</p>}
          <button className="btn btn-primary" type="submit" disabled={pending || (writing && !text)} style={{ width: "100%", marginTop: 4 }}
            onClick={() => { if (high && text.trim()) copyText(text).then(setCopied); }}>
            {pending ? "Sending…" : high ? "Copy & post on Google" : "Send on WhatsApp"}
          </button>
          {high && <p className="muted" style={{ margin: 0, fontSize: ".8rem", textAlign: "center" }}>We copy your review, then open Google. Just paste it there.</p>}
        </div>
      )}
    </form>
  );
}
