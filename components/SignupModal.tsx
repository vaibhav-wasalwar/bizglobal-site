"use client";
import { useEffect, useState } from "react";
import { money, type Plan } from "@/lib/content";
import { useApi } from "./useApi";
import PasswordField from "./PasswordField";

const TYPES = ["Café & Restaurant", "Bakery & Sweets", "Salon & Spa", "Gym & Fitness", "Retail shop", "Clinic & Pharmacy", "Gaming club", "Hotel & Stay", "Other"];
const CODES = [["91", "+91"], ["971", "+971"], ["1", "+1"], ["44", "+44"]];
const TITLES = ["Your business", "Create your login", "Start your free trial", "You're all set"];
const TRIAL_DAYS = 3;

type Cycle = "monthly" | "yearly";

const fmtDay = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "";

/** Multi-step signup opened by "Get Basic / Growth / Pro". Creates a real business account on a free trial. */
export default function SignupModal({ plan, startYearly, onClose }: { plan: Plan; startYearly: boolean; onClose: () => void }) {
  const api = useApi();
  const [step, setStep] = useState(0);
  const [cycle, setCycle] = useState<Cycle>(startYearly ? "yearly" : "monthly");
  const [f, setF] = useState({ businessName: "", type: TYPES[0], name: "", country: "91", phone: "", email: "", city: "", promo: "", website: "" });
  const [promoNote, setPromoNote] = useState("");
  const [mode, setMode] = useState<"create" | "signin">("create");
  const [loginEmail, setLoginEmail] = useState("");
  const [called, setCalled] = useState(false);
  const [trialEnds, setTrialEnds] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);

  const yearly = cycle === "yearly";
  const price = yearly ? plan.price_yearly : plan.price_monthly;
  const label = `${plan.name} plan (${yearly ? "1 year" : "1 month"})`;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const details = { ...f, plan: plan.slug, cycle };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);

  function check1() {
    if (!f.businessName.trim()) return "Please enter your business name.";
    if (!f.name.trim()) return "Please enter your name.";
    if (f.phone.replace(/\D/g, "").length < 8) return "Please enter a valid WhatsApp number.";
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return "Please enter a valid email.";
    return "";
  }

  function next1(e: React.FormEvent) {
    e.preventDefault();
    const err = check1();
    if (err) return api.setError(err);
    api.setError("");
    if (!loginEmail) setLoginEmail(f.email.trim());
    setStep(1);
  }

  async function callMe() {
    const err = check1();
    if (err) return api.setError(err);
    const r = await api.post("/api/signup/callback", details);
    if (r) setCalled(true);
  }

  function applyPromo() {
    const code = f.promo.trim().toUpperCase();
    if (!code) return setPromoNote("");
    setF({ ...f, promo: code });
    setPromoNote(`Code ${code} saved. Our team will apply it to your first bill.`);
  }

  async function next2(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") || "");
    if (mode === "create") {
      if (password.length < 8) return api.setError("Password must be at least 8 characters.");
      const r = await api.post<{ trialEndsOn: string }>("/api/signup/create", { ...details, loginEmail, password });
      if (!r) return;
      setTrialEnds(r.trialEndsOn);
      setStep(2);
    } else {
      const r = await api.post("/api/auth/login", { kind: "business", email: loginEmail, password });
      if (!r) return;
      setStep(2);
    }
  }

  async function startTrial() {
    const r = await api.post<{ trialEndsOn: string | null; requested?: boolean }>("/api/signup/confirm", details);
    if (!r) return;
    if (r.trialEndsOn) setTrialEnds(r.trialEndsOn);
    setRequested(!!r.requested);
    setStep(3);
  }

  const summary = (
    <div className="su-sum">
      <div className="su-line"><span>{label}</span><span>{money(price)}</span></div>
      {step >= 1 && <div className="su-line su-free"><span>{TRIAL_DAYS}-day free trial</span><span>−{money(price)}</span></div>}
      {f.promo && promoNote && <div className="su-line su-muted"><span>Promo code {f.promo}</span><span>applied later</span></div>}
      <div className="su-line su-total"><span>Total today</span><span>{step >= 1 ? money(0) : money(price)}</span></div>
      {step >= 1 && <div className="su-after">After the trial: {money(price)}/{yearly ? "year" : "month"}. No payment needed to start.</div>}
    </div>
  );

  return (
    <div className="su-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="su" role="dialog" aria-modal="true" aria-labelledby="su-title">
        <div className="su-head">
          <h2 id="su-title">{TITLES[step]}</h2>
          <button type="button" className="su-x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="su-bars">{TITLES.map((t, i) => <span key={t} className={i <= step ? "on" : ""} />)}</div>

        {step === 0 && (called ? (
          <div className="su-body">
            <div className="su-done-ico">📞</div>
            <h3 className="center">Thanks, {f.name.split(" ")[0]}!</h3>
            <p className="muted center">Our team will call you on +{f.country} {f.phone} within one working day to set up your {plan.name} plan.</p>
            <div className="su-foot"><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></div>
          </div>
        ) : (
          <form onSubmit={next1}>
            <div className="su-body">
              <div className="su-plan">
                <div><small>You&apos;re getting</small><b>{plan.name} plan</b></div>
                <div className="toggle su-toggle" role="group" aria-label="Billing period">
                  <button type="button" className={!yearly ? "on" : ""} onClick={() => setCycle("monthly")}>Monthly</button>
                  <button type="button" className={yearly ? "on" : ""} onClick={() => setCycle("yearly")}>Yearly</button>
                </div>
              </div>
              <div className="su-grid">
                <label>Business name<input value={f.businessName} onChange={set("businessName")} maxLength={160} autoFocus /></label>
                <label>Type of business<select value={f.type} onChange={set("type")}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
                <label>Your name<input value={f.name} onChange={set("name")} maxLength={120} autoComplete="name" /></label>
                <label>WhatsApp number
                  <div className="su-phone">
                    <select value={f.country} onChange={set("country")} aria-label="Country code">{CODES.map(([c, l]) => <option key={c} value={c}>{l}</option>)}</select>
                    <input value={f.phone} onChange={set("phone")} inputMode="tel" maxLength={20} placeholder="98765 43210" autoComplete="tel-national" />
                  </div>
                </label>
                <label>Email<input type="email" value={f.email} onChange={set("email")} maxLength={200} autoComplete="email" /></label>
                <label>City<input value={f.city} onChange={set("city")} maxLength={80} autoComplete="address-level2" /></label>
              </div>
              <div className="su-promo">
                <input value={f.promo} onChange={(e) => { set("promo")(e); setPromoNote(""); }} placeholder="Promo or referral code" maxLength={40} aria-label="Promo or referral code" />
                <button type="button" className="btn btn-ghost" onClick={applyPromo}>Apply</button>
              </div>
              {promoNote && <p className="su-note">{promoNote}</p>}
              <input value={f.website} onChange={set("website")} tabIndex={-1} autoComplete="off" style={{ display: "none" }} />
              {summary}
              {api.error && <div className="msg err">{api.error}</div>}
            </div>
            <div className="su-foot">
              <button type="button" className="btn btn-ghost" onClick={callMe} disabled={api.busy}>Call me instead</button>
              <button className="btn btn-primary" disabled={api.busy}>Continue</button>
            </div>
          </form>
        ))}

        {step === 1 && (
          <form onSubmit={next2}>
            <div className="su-body">
              <p className="muted">{mode === "create"
                ? "You'll use this email and password to open your dashboard on any phone or computer."
                : `Sign in to your BizGlobal account to put it on the ${plan.name} plan.`}</p>
              <label>Email<input type="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} required maxLength={200} autoComplete="email" autoFocus={!loginEmail} /></label>
              <label>{mode === "create" ? "Create a password (8+ characters)" : "Password"}
                <PasswordField key={mode} autoComplete={mode === "create" ? "new-password" : "current-password"} />
              </label>
              <p className="su-switch">{mode === "create"
                ? <>Already have a login? <button type="button" onClick={() => { setMode("signin"); api.setError(""); }}>Sign in instead</button></>
                : <>New to BizGlobal? <button type="button" onClick={() => { setMode("create"); api.setError(""); }}>Create a login instead</button></>}</p>
              {summary}
              {api.error && <div className="msg err">{api.error}</div>}
            </div>
            <div className="su-foot">
              <button type="button" className="btn btn-ghost" onClick={() => { setStep(0); api.setError(""); }} disabled={api.busy}>Back</button>
              <button className="btn btn-primary" disabled={api.busy}>{api.busy ? "Please wait…" : mode === "create" ? "Create login and continue" : "Sign in and continue"}</button>
            </div>
          </form>
        )}

        {step === 2 && (
          <div>
            <div className="su-body">
              <div className="su-plan"><div><small>Your plan</small><b>{plan.name} · {yearly ? "Yearly" : "Monthly"}</b></div><b>{money(price)}<small>/{yearly ? "year" : "month"}</small></b></div>
              <ul className="ticks su-ticks">
                {plan.includes.map((i) => <li key={i}>{i}</li>)}
              </ul>
              <div className="su-sum">
                <div className="su-line"><span>Free trial</span><span>{TRIAL_DAYS} days{trialEnds ? `, till ${fmtDay(trialEnds)}` : ""}</span></div>
                <div className="su-line"><span>Payment</span><span>Not needed now</span></div>
                <div className="su-line su-total"><span>Total today</span><span>{money(0)}</span></div>
                <div className="su-after">We&apos;ll WhatsApp you before the trial ends to keep your plan going. You can stop any time.</div>
              </div>
              {api.error && <div className="msg err">{api.error}</div>}
            </div>
            <div className="su-foot">
              <button type="button" className="btn btn-primary" onClick={startTrial} disabled={api.busy}>{api.busy ? "Starting…" : "Start my free trial"}</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <div className="su-body">
              <div className="su-done-ico">🎉</div>
              {requested ? (
                <p className="center">You&apos;re signed in. Our team will call you to switch you to the <b>{plan.name}</b> plan.</p>
              ) : (
                <p className="center">Your <b>{plan.name}</b> trial is on{trialEnds ? <> till <b>{fmtDay(trialEnds)}</b></> : null}. Every tool in your plan is ready to use.</p>
              )}
              <ol className="su-next">
                <li>Add your Google review link in Settings</li>
                <li>Set up your loyalty card</li>
                <li>Print your review QR for the counter</li>
              </ol>
            </div>
            <div className="su-foot">
              <a className="btn btn-primary" href="/app">Open my dashboard</a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
