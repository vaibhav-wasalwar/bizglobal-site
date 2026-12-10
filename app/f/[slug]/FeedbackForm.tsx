"use client";
import { startTransition, useActionState, useEffect, useState } from "react";
import { submitFeedback, type FeedbackState } from "./actions";

const LABELS = ["", "Very bad", "Not good", "Okay", "Good", "Loved it"];

/**
 * Review QR page. 4–5 stars: saved, then the guest goes straight to the Google review page.
 * 1–3 stars: guest says what went wrong, it's saved as a private alert, then WhatsApp opens
 * a chat with the business with the complaint already typed.
 */
export default function FeedbackForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState<FeedbackState, FormData>(submitFeedback, {});
  const [rating, setRating] = useState(0);
  const next = state.googleUrl || state.whatsappUrl;

  useEffect(() => {
    if (state.done && next) window.location.href = next;
  }, [state.done, next]);

  function pick(n: number) {
    setRating(n);
    if (n >= 4) {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("rating", String(n));
      startTransition(() => action(fd));
    }
  }

  if (state.done) {
    return (
      <div style={{ marginTop: 20 }}>
        <p style={{ fontSize: "1.2rem", fontWeight: 600 }}>Thank you for your feedback!</p>
        {state.googleUrl ? (
          <>
            <p className="muted">Taking you to Google… If nothing happens, tap below.</p>
            <a className="btn btn-primary" href={state.googleUrl}>Post a Google review</a>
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
      <p style={{ textAlign: "center", minHeight: 22, margin: "0 0 12px", fontWeight: 600 }}>
        {rating >= 4 && pending ? "Thank you! Opening Google…" : LABELS[rating]}
      </p>
      {low && (
        <>
          <div style={{ display: "grid", gap: 10 }}>
            <textarea name="comment" rows={3} maxLength={2000} placeholder="What went wrong? (optional)" className="fb-input" />
            <input name="name" maxLength={120} placeholder="Your name (optional)" className="fb-input" />
            <input name="phone" inputMode="tel" maxLength={30} placeholder="Your WhatsApp number (optional)" className="fb-input" />
          </div>
          {state.error && <p style={{ color: "#c0392b", margin: "10px 0 0" }}>{state.error}</p>}
          <button className="btn btn-primary" type="submit" disabled={pending} style={{ width: "100%", marginTop: 14 }}>
            {pending ? "Sending…" : "Send"}
          </button>
        </>
      )}
      {!low && state.error && <p style={{ color: "#c0392b", margin: "10px 0 0", textAlign: "center" }}>{state.error}</p>}
    </form>
  );
}
