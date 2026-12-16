"use client";
import { useEffect, useState } from "react";
import BrandLogo from "@/components/BrandLogo";
import PIcon from "@/components/PIcon";
import { phoneText } from "@/lib/portal-text";
import { acceptInvite, checkCode, loginWithPin, sendCode, setPinWithCode, startLogin } from "./actions";
import { Digits, useSend } from "./ui";

type Step = "phone" | "pin" | "code" | "new" | "again" | "forgot" | "locked";
export const REMEMBER = "bg-staff-phone";
const easy = (p: string) => /^(\d)\1{3}$/.test(p) || "0123456789".includes(p) || "9876543210".includes(p);

/** Login with mobile number and PIN; the first time, or after "Forgot PIN", a code and a new PIN. With an invite, only the PIN. */
export default function StaffLogin({ invite }: { invite?: { token: string; phone: string; needsOldPin: boolean } }) {
  const s = useSend();
  const [step, setStep] = useState<Step>(invite ? (invite.needsOldPin ? "pin" : "new") : "phone");
  const [phone, setPhone] = useState(invite?.phone ?? ""), [typed, setTyped] = useState("");
  const [code, setCode] = useState(""), [pin, setPin] = useState(""), [again, setAgain] = useState("");
  const [dev, setDev] = useState(""), [wait, setWait] = useState(0), [lock, setLock] = useState(0);
  useEffect(() => {
    if (invite) return;
    try { const p = localStorage.getItem(REMEMBER); if (p) { setPhone(p); setStep("pin"); } } catch { /* private mode */ }
  }, [invite]);
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);

  const go = (x: Step) => { s.setError(""); setStep(x); };
  const enter = () => { try { localStorage.setItem(REMEMBER, phone); } catch { /* private mode */ } window.location.href = "/staff"; };
  const other = () => { try { localStorage.removeItem(REMEMBER); } catch { /* private mode */ } setPin(""); setPhone(""); go("phone"); };
  const sent = (r: { phone?: string; devCode?: string }) => { setPhone(r.phone || phone); setDev(r.devCode || ""); setCode(""); setPin(""); setAgain(""); setWait(30); go("code"); };

  async function first(e: React.FormEvent) {
    e.preventDefault();
    const r = await s.run(() => startLogin(typed));
    if (r?.step === "pin") { setPhone(r.phone!); go("pin"); } else if (r) sent(r);
  }
  async function newCode() { const r = await s.run(() => sendCode(phone)); if (r) sent(r); }
  async function tryPin(v: string) {
    setPin(v);
    if (v.length < 4 || s.busy) return;
    const r = await s.run(() => (invite ? acceptInvite(invite.token, v) : loginWithPin(phone, v)));
    if (r?.lockedMin) { setLock(r.lockedMin); setPin(""); go("locked"); } else if (r) enter(); else setPin("");
  }
  async function tryCode(v: string) {
    setCode(v);
    if (v.length === 6 && !s.busy && (await s.run(() => checkCode(phone, v)))) go("new");
  }
  async function trySecond(v: string) {
    setAgain(v);
    if (v.length < 4 || s.busy) return;
    if (v !== pin) { setAgain(""); s.setError("The two PINs are not the same. Try again, or go back and choose a new one."); return; }
    const r = await s.run(() => (invite ? acceptInvite(invite.token, v) : setPinWithCode(phone, code, v)));
    if (r) enter(); else setAgain("");
  }
  const err = s.error && <p className="sa-err" role="alert">{s.error}</p>;
  const back = (to: Step) => <button type="button" className="sa-ib" style={{ marginLeft: -10 }} aria-label="Back" onClick={() => { setAgain(""); go(to); }}><PIcon name="left" size={24} /></button>;

  if (step === "phone") return (
    <form onSubmit={first}>
      <BrandLogo tone="dark" height={28} />
      <div><h1>Staff login</h1><p className="mu">Use the mobile number your restaurant has for you.</p></div>
      <label>Mobile number<span className="sa-phone">+91<input type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98xxxxxxxx" maxLength={16} value={typed} onChange={(e) => setTyped(e.target.value)} required autoFocus /></span></label>
      {s.error && <p className="sa-note bad" role="alert">{s.error}</p>}
      <button className="sa-btn pri" disabled={s.busy}>{s.busy ? "Checking…" : "Continue"}</button>
    </form>
  );
  if (step === "pin") return (
    <div className="in">
      {!invite && <BrandLogo tone="dark" height={28} />}
      <div><h1>Enter your PIN</h1><p className="mu">{phoneText(phone)}{invite && ". You already use the staff app at another place, so your PIN stays the same."}</p></div>
      <Digits n={4} value={pin} set={tryPin} hidden bad={!!s.error} label="Your 4-digit PIN" auto />
      {s.busy ? <p className="mu" style={{ textAlign: "center" }}>Checking…</p> : err}
      {!invite && <div className="sa-sp"><button type="button" className="sa-link" onClick={() => go("forgot")}>Forgot PIN?</button><button type="button" className="sa-link" onClick={other}>Not you?</button></div>}
    </div>
  );
  if (step === "forgot") return (
    <div className="in">
      {back("pin")}
      <div><h1>Forgot your PIN?</h1><p className="mu">We will send a code on WhatsApp. After that you choose a new PIN.</p></div>
      <div className="sa-card sa-sp"><span className="mu">Send to</span><b>{phoneText(phone)}</b></div>
      {s.error && <p className="sa-note bad" role="alert">{s.error}</p>}
      <button className="sa-btn pri" onClick={newCode} disabled={s.busy}>{s.busy ? "Sending…" : "Send code"}</button>
      <p className="mu sm">Number changed, or no code? Your owner can update your number or send you a new invite.</p>
    </div>
  );
  if (step === "locked") return (
    <div className="sa-emp" style={{ padding: "24px 0" }}>
      <div className="sa-ic"><PIcon name="lock" size={32} /></div><h2>Login is locked</h2>
      <p className="mu">Too many wrong PINs. Try again in <b>{lock >= 120 ? `${Math.ceil(lock / 60)} hours` : `${lock} minute${lock === 1 ? "" : "s"}`}</b>.</p>
      {!invite && <button className="sa-btn pri" onClick={() => go("forgot")}>Forgot PIN? Get a code</button>}
      <button className="sa-btn" onClick={() => go("pin")}>Back</button>
    </div>
  );
  if (step === "code") return (
    <div className="in">
      {back("phone")}
      <div><h1>Enter the code</h1><p className="mu">We sent a 6-digit code on WhatsApp to <b>{phoneText(phone)}</b></p></div>
      {dev && <p className="sa-note warn">Test mode (WhatsApp is not connected yet). Your code is <b>{dev}</b></p>}
      <Digits n={6} value={code} set={tryCode} bad={!!s.error} label="6-digit code" auto />
      {s.busy ? <p className="mu" style={{ textAlign: "center" }}>Checking…</p> : err}
      <button type="button" className="sa-link" style={{ justifySelf: "center" }} disabled={wait > 0 || s.busy} onClick={newCode}>{wait ? `Send the code again in 0:${String(wait).padStart(2, "0")}` : "Send a new code"}</button>
    </div>
  );
  if (step === "new") return (
    <div className="in">
      <div><h1>Choose a 4-digit PIN</h1><p className="mu">You will use this PIN to log in from now on.</p></div>
      <Digits n={4} value={pin} hidden label="New PIN" auto bad={!!s.error}
        set={(v) => { s.setError(""); setPin(v); if (v.length === 4) { if (easy(v)) { setPin(""); s.setError("This PIN is too easy to guess. Choose another one."); } else go("again"); } }} />
      {err}
    </div>
  );
  if (step === "again") return (
    <div className="in">
      {back("new")}
      <div><h1>Enter the PIN again</h1><p className="mu">Type the same 4 digits once more.</p></div>
      <Digits key="again" n={4} value={again} set={trySecond} hidden bad={!!s.error} label="New PIN again" auto />
      {s.busy ? <p className="mu" style={{ textAlign: "center" }}>Saving…</p> : err}
    </div>
  );
  return null;
}
