"use client";
import Link from "next/link";
import { useState } from "react";
import { useApi } from "./useApi";

const go = (r: { redirect?: string } | null) => { if (r) window.location.href = r.redirect || "/account"; };
const formData = (e: React.FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(e.currentTarget));

export function RegisterForm() {
  const api = useApi();
  return (
    <form className="form" onSubmit={async (e) => { e.preventDefault(); go(await api.post("/api/auth/register", formData(e))); }}>
      <label>Business name<input name="businessName" required maxLength={160} /></label>
      <div className="row">
        <label>Your name<input name="name" required maxLength={120} autoComplete="name" /></label>
        <label>City<input name="city" maxLength={80} /></label>
      </div>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>WhatsApp number<input name="phone" type="tel" required placeholder="98xxxxxxxx" autoComplete="tel" /></label>
      <label>Password<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
      {api.error && <div className="msg err">{api.error}</div>}
      <button className="btn btn-primary auth-btn" disabled={api.busy}>{api.busy ? "Creating…" : "Create business account"}</button>
      <Link href="/login" className="auth-link" style={{ textAlign: "center" }}>Already registered? Sign in</Link>
    </form>
  );
}

export function JoinForm({ code = "" }: { code?: string }) {
  const api = useApi();
  return (
    <form className="form" onSubmit={async (e) => { e.preventDefault(); go(await api.post("/api/auth/join", formData(e))); }}>
      <label>Invite code<input name="code" required defaultValue={code} placeholder="e.g. 7KQ2MX9A" style={{ textTransform: "uppercase", letterSpacing: ".1em" }} /></label>
      <label>Your name<input name="name" required maxLength={120} autoComplete="name" /></label>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>WhatsApp number (optional)<input name="phone" type="tel" placeholder="98xxxxxxxx" autoComplete="tel" /></label>
      <label>Password<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
      {api.error && <div className="msg err">{api.error}</div>}
      <button className="btn btn-primary auth-btn" disabled={api.busy}>{api.busy ? "Joining…" : "Join business"}</button>
    </form>
  );
}

export function ForgotForm({ kind }: { kind: "business" | "team" }) {
  const api = useApi();
  const [done, setDone] = useState<{ message: string; devLink?: string } | null>(null);
  if (done)
    return (
      <div className="form">
        <div className="msg ok">{done.message}</div>
        {done.devLink && <div className="dev-hint">Test mode (email not connected yet): <a href={done.devLink} style={{ textDecoration: "underline" }}>open reset link</a></div>}
        <Link href="/login" className="btn auth-alt">Back to sign in</Link>
      </div>
    );
  return (
    <form className="form" onSubmit={async (e) => { e.preventDefault(); const r = await api.post<{ message: string; devLink?: string }>("/api/auth/forgot", { kind, ...formData(e) }); if (r) setDone(r); }}>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      {api.error && <div className="msg err">{api.error}</div>}
      <button className="btn btn-primary auth-btn" disabled={api.busy}>{api.busy ? "Sending…" : "Send reset link"}</button>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const api = useApi();
  const [done, setDone] = useState("");
  if (done) return <div className="form"><div className="msg ok">{done}</div><Link href="/login" className="btn btn-primary auth-btn">Sign in</Link></div>;
  return (
    <form className="form" onSubmit={async (e) => {
      e.preventDefault();
      const f = formData(e);
      if (f.password !== f.confirm) { api.setError("The two passwords don't match."); return; }
      const r = await api.post<{ message: string }>("/api/auth/reset", { token, password: f.password });
      if (r) setDone(r.message);
    }}>
      <label>New password<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
      <label>Type it again<input name="confirm" type="password" required minLength={8} autoComplete="new-password" /></label>
      {api.error && <div className="msg err">{api.error}</div>}
      <button className="btn btn-primary auth-btn" disabled={api.busy}>{api.busy ? "Saving…" : "Set new password"}</button>
    </form>
  );
}
