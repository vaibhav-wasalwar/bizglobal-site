"use client";
import { useState } from "react";
import { demoOptions } from "@/lib/content";

function nextDays(n: number) {
  const out: string[] = [];
  const d = new Date();
  while (out.length < n) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`); // Mon–Sat, local date
  }
  return out;
}

export default function DemoForm({ defaultProduct }: { defaultProduct?: string }) {
  const [state, setState] = useState<"idle" | "sending" | "ok" | "err">("idle");
  const [error, setError] = useState("");
  const days = nextDays(12);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("sending");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch("/api/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).catch(() => null);
    if (res?.ok) { setState("ok"); return; }
    const body = await res?.json().catch(() => ({}));
    setError(body?.error || "Something went wrong. Please try WhatsApp instead.");
    setState("err");
  }

  if (state === "ok")
    return (
      <div className="msg ok">
        Your demo is booked! We&apos;ll confirm on WhatsApp shortly.
      </div>
    );

  return (
    <form className="form" onSubmit={onSubmit}>
      <div className="fstep">
        <h3><i>1</i>What would you like to see?</h3>
        <div className="opts">
          {demoOptions.products.map((p, i) => (
            <label key={p} className="opt">
              <input type="radio" name="product" value={p} required defaultChecked={defaultProduct ? p === defaultProduct : i === 0} />
              <span>{p}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="fstep">
        <h3><i>2</i>Pick a day</h3>
        <div className="opts">
          {days.map((d, i) => (
            <label key={d} className="opt">
              <input type="radio" name="preferred_date" value={d} required defaultChecked={i === 0} />
              <span>{new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="fstep">
        <h3><i>3</i>Pick a time</h3>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>Indian time, Monday to Saturday.</p>
        <div className="opts">
          {demoOptions.times.map((t) => (
            <label key={t} className="opt">
              <input type="radio" name="preferred_time" value={t} required />
              <span>{t}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="fstep">
        <h3><i>4</i>Your details</h3>
        <div className="row">
          <label>Business name<input name="business_name" required maxLength={160} /></label>
          <label>Your name<input name="name" required maxLength={120} /></label>
        </div>
        <div className="row">
          <label>WhatsApp number<input name="whatsapp" type="tel" required maxLength={20} pattern="[0-9+ \-]{8,20}" /></label>
          <label>City<input name="city" maxLength={80} /></label>
        </div>
        <label>Preferred format
          <select name="format" required defaultValue={demoOptions.formats[0]}>
            {demoOptions.formats.map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
      </div>
      <input name="website" tabIndex={-1} autoComplete="off" style={{ display: "none" }} />
      {state === "err" && <div className="msg err">{error}</div>}
      <button className="btn btn-primary" disabled={state === "sending"}>
        {state === "sending" ? "Booking…" : "Book my demo"}
      </button>
    </form>
  );
}
