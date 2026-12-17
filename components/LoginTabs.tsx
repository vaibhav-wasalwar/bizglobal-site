"use client";
import Link from "next/link";
import { useState } from "react";
import OtpLogin from "./OtpLogin";
import PasswordField from "./PasswordField";
import { useApi } from "./useApi";
import { brand } from "@/lib/content";

type Tab = "business" | "staff" | "customer" | "team";

function PasswordLogin({ kind, forgot }: { kind: "business" | "team"; forgot?: React.ReactNode }) {
  const api = useApi();
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const r = await api.post<{ redirect: string }>("/api/auth/login", { kind, ...f });
    if (r) window.location.href = r.redirect || "/account";
  }
  return (
    <form className="form" onSubmit={onSubmit}>
      <label><span>{kind === "team" ? "Email or admin username" : "Email"} <i className="req">*</i></span><input name="email" type={kind === "team" ? "text" : "email"} autoComplete="username" autoCapitalize="none" required /></label>
      <label><span>Password <i className="req">*</i></span><PasswordField /></label>
      {forgot}
      {api.error && <div className="msg err">{api.error}</div>}
      <button className="btn btn-primary auth-btn" disabled={api.busy}>{api.busy ? "Logging in…" : "Login"}</button>
    </form>
  );
}

function StaffPanel({ kind }: { kind: "business" | "team" }) {
  const [otp, setOtp] = useState(false);
  return (
    <>
      {otp ? <OtpLogin kind={kind} /> : <PasswordLogin kind={kind} forgot={<Link href={`/forgot?kind=${kind}`} className="auth-forgot">Forgot your password?</Link>} />}
      <div className="form" style={{ marginTop: 12 }}>
        <button type="button" className="btn auth-alt" onClick={() => setOtp(!otp)}>
          {otp ? "Login with email and password instead" : "Login with a WhatsApp code instead"}
        </button>
      </div>
    </>
  );
}

export default function LoginTabs({ initial = "business" }: { initial?: Tab }) {
  const [tab, setTab] = useState<Tab>(initial);
  return (
    <>
      <div className="tabs four" role="tablist">
        {([["business", "Business"], ["staff", "Staff"], ["customer", "Customer"], ["team", `${brand.name} team`]] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {tab === "business" && (
        <>
          <StaffPanel key="business" kind="business" />
          <hr className="auth-sep" />
          <h3>New here?</h3>
          <div className="form">
            <Link href="/register" className="btn auth-alt">Register a new business</Link>
            <Link href="/join" className="auth-link" style={{ textAlign: "center" }}>I work at a business that invited me</Link>
          </div>
          <p className="auth-note" style={{ marginTop: 12 }}>Customers: use the <b>Customer</b> tab. No sign-up needed, just your mobile number.</p>
        </>
      )}

      {tab === "staff" && (
        <div className="form">
          <p className="auth-note" style={{ margin: 0 }}>Work at a restaurant or shop that uses {brand.name}? See your attendance, salary slips and leave, and send requests to your owner.</p>
          <a href="/staff/login" className="btn btn-primary auth-btn">Log in with mobile number and PIN</a>
          <p className="auth-note" style={{ margin: 0 }}>First time? Use the mobile number your owner has for you, or open the invite link they sent.</p>
        </div>
      )}

      {tab === "customer" && (
        <>
          <p className="auth-note">See your loyalty cards and offers from every business you visit. New or returning, just enter your mobile number and we&apos;ll send a one-time code to your WhatsApp.</p>
          <OtpLogin key="customer" kind="customer" />
        </>
      )}

      {tab === "team" && (
        <>
          <StaffPanel key="team" kind="team" />
          <p className="auth-note" style={{ marginTop: 12 }}>{brand.name} team logins are added by the super admin or your manager. The super admin can sign in here too.</p>
        </>
      )}
    </>
  );
}
