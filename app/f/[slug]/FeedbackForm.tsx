"use client";
import { useActionState, useState } from "react";
import { submitFeedback, type FeedbackState } from "./actions";

const LABELS = ["", "Very bad", "Not good", "Okay", "Good", "Loved it"];

export default function FeedbackForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState<FeedbackState, FormData>(submitFeedback, {});
  const [rating, setRating] = useState(0);

  if (state.done) {
    return (
      <div style={{ marginTop: 20 }}>
        <p style={{ fontSize: "1.2rem", fontWeight: 600 }}>Thank you for your feedback!</p>
        {state.googleUrl ? (
          <>
            <p className="muted">Glad you liked it. Would you share it on Google too?</p>
            <a className="btn btn-primary" href={state.googleUrl} target="_blank" rel="noopener">Post a Google review</a>
          </>
        ) : (
          <p className="muted">The owner reads every message and will work on it.</p>
        )}
      </div>
    );
  }

  return (
    <form action={action} style={{ textAlign: "left" }}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="rating" value={rating || ""} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999 }} />
      <div className="fb-stars" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`}
            className={n <= rating ? "on" : ""} onClick={() => setRating(n)}>★</button>
        ))}
      </div>
      <p style={{ textAlign: "center", minHeight: 22, margin: "0 0 12px", fontWeight: 600 }}>{LABELS[rating]}</p>
      {rating > 0 && (
        <div style={{ display: "grid", gap: 10 }}>
          <textarea name="comment" rows={3} maxLength={2000} placeholder={rating <= 3 ? "What went wrong? (optional)" : "Anything you'd like to add? (optional)"} className="fb-input" />
          <input name="name" maxLength={120} placeholder="Your name (optional)" className="fb-input" />
          <input name="phone" inputMode="tel" maxLength={30} placeholder="WhatsApp number (optional, for loyalty stamps)" className="fb-input" />
        </div>
      )}
      {state.error && <p style={{ color: "#c0392b", margin: "10px 0 0" }}>{state.error}</p>}
      <button className="btn btn-primary" type="submit" disabled={!rating || pending} style={{ width: "100%", marginTop: 14 }}>
        {pending ? "Sending…" : "Send feedback"}
      </button>
    </form>
  );
}
