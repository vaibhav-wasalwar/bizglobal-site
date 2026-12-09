"use client";
import { useState } from "react";

export default function LeadForm({ source = "contact" }: { source?: string }) {
  const [state, setState] = useState<"idle" | "sending" | "ok" | "err">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("sending");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, source }),
    }).catch(() => null);
    if (res?.ok) { setState("ok"); e.currentTarget?.reset(); return; }
    const body = await res?.json().catch(() => ({}));
    setError(body?.error || "Something went wrong. Please try WhatsApp instead.");
    setState("err");
  }

  if (state === "ok") return <div className="msg ok">Thanks! We&apos;ll call you back shortly.</div>;

  return (
    <form className="form" onSubmit={onSubmit}>
      <div className="row">
        <label>Your name<input name="name" required maxLength={120} /></label>
        <label>WhatsApp / phone<input name="phone" type="tel" required maxLength={20} pattern="[0-9+ \-]{8,20}" /></label>
      </div>
      <label>Business name<input name="business" maxLength={160} /></label>
      <label>What do you need help with?<textarea name="message" rows={3} maxLength={2000} /></label>
      {/* Honeypot: bots fill it, people don't see it */}
      <input name="website" tabIndex={-1} autoComplete="off" style={{ display: "none" }} />
      {state === "err" && <div className="msg err">{error}</div>}
      <button className="btn btn-primary" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Request a call back"}
      </button>
    </form>
  );
}
