"use client";
import { useState } from "react";
import { useApi } from "./useApi";

const COUNTRIES = [
  { code: "91", label: "+91" },
  { code: "971", label: "+971" },
  { code: "1", label: "+1" },
  { code: "44", label: "+44" },
];

type Kind = "business" | "team" | "customer";

/** Mobile number → WhatsApp code → signed in. */
export default function OtpLogin({ kind, cta = "Send code" }: { kind: Kind; cta?: string }) {
  const api = useApi();
  const [country, setCountry] = useState("91");
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState(""); // normalized, once code is sent
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState("");

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const r = await api.post<{ phone: string; devCode?: string }>("/api/auth/otp/send", { kind, country, phone: number.startsWith("+") ? number : `${country}${number.replace(/\D/g, "").replace(/^0/, "")}` });
    if (r) { setPhone(r.phone); setDevCode(r.devCode || ""); }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    const r = await api.post<{ redirect: string }>("/api/auth/otp/verify", { kind, phone, code });
    if (r) window.location.href = r.redirect || "/account";
  }

  if (!phone)
    return (
      <form className="form" onSubmit={send}>
        <label>Mobile number
          <div className="phone-row">
            <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country code">
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
            <input type="tel" inputMode="numeric" placeholder="98xxxxxxxx" value={number} onChange={(e) => setNumber(e.target.value)} required maxLength={15} autoComplete="tel-national" />
          </div>
        </label>
        {api.error && <div className="msg err">{api.error}</div>}
        <button className="btn btn-primary auth-btn" disabled={api.busy}>{api.busy ? "Sending…" : cta}</button>
      </form>
    );

  return (
    <form className="form" onSubmit={verify}>
      <p className="auth-note" style={{ margin: 0 }}>
        If <b>+{phone}</b> {kind === "customer" ? "is on WhatsApp" : "has an account"}, we&apos;ve sent it a 6-digit code.
      </p>
      {devCode && <div className="dev-hint">Test mode (WhatsApp not connected yet): your code is <b>{devCode}</b></div>}
      <label>6-digit code
        <input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} required autoFocus />
      </label>
      {api.error && <div className="msg err">{api.error}</div>}
      <button className="btn btn-primary auth-btn" disabled={api.busy || code.length !== 6}>{api.busy ? "Checking…" : "Verify and sign in"}</button>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <button type="button" className="auth-link" onClick={() => { setPhone(""); setCode(""); api.setError(""); }}>Change number</button>
        <button type="button" className="auth-link" onClick={() => send()} disabled={api.busy}>Resend code</button>
      </div>
    </form>
  );
}
