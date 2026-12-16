"use client";
import Link from "next/link";
import { useState } from "react";
import PIcon from "@/components/PIcon";
import { firstName } from "@/lib/portal-text";
import Dialog from "../../requests/Dialog";
import { checkDoc, createInvite, setApp } from "./actions";

type DocToCheck = { id: string; name: string; pdf: boolean; sent: string };
export type Person = { id: number; name: string; role: string; initials: string; phone: string; phoneText: string; state: "using" | "invited" | "none" | "off"; invited: boolean; seen: string; docs: DocToCheck[] };
const STATE = { using: ["Using the app", "g"], invited: ["Invited", ""], none: ["Not invited", "b"], off: ["Switched off", "n"] } as const;
const Who = ({ p }: { p: Person }) => <div className="rq-who"><span className="rq-av" aria-hidden="true">{p.initials}</span><span><Link href={`/app/staff/${p.id}`}><b>{p.name}</b></Link><small>{p.role}</small></span></div>;

export default function StaffList({ people, can, business }: { people: Person[]; can: boolean; business: string }) {
  const [inv, setInv] = useState<{ p: Person; url: string; qr: string } | null>(null), [ask, setAsk] = useState<{ p: Person; what: "reset" | "off" } | null>(null);
  const [doc, setDoc] = useState<{ p: Person; d: DocToCheck } | null>(null), [busy, setBusy] = useState(0), [err, setErr] = useState("");

  async function run(p: Person, fn: () => Promise<{ error?: string }>) {
    setBusy(p.id); setErr("");
    try { const r = await fn(); if (r.error) setErr(r.error); return !r.error; } catch { setErr("Not saved. Check your internet and try again."); return false; } finally { setBusy(0); }
  }
  const invite = (p: Person) => run(p, async () => {
    const r = await createInvite(p.id);
    if (!r.path) return r;
    const url = window.location.origin + r.path, { toDataURL } = await import("qrcode");
    setAsk(null); setInv({ p, url, qr: await toDataURL(url, { width: 420, margin: 1 }) });
    return {};
  });
  const actions = (p: Person) => !can ? null : !p.phone ? <Link className="app-btn" href={`/app/staff/${p.id}?edit=1`}>Add number</Link>
    : p.state === "off" ? <button className="app-btn" disabled={!!busy} onClick={() => run(p, () => setApp(p.id, true))}>Turn on</button>
    : p.state === "using" ? <><button className="app-btn" disabled={!!busy} onClick={() => setAsk({ p, what: "reset" })}>Reset PIN</button><button className="app-btn rq-no" disabled={!!busy} onClick={() => setAsk({ p, what: "off" })}>Turn off</button></>
    : <button className={`app-btn ${p.state === "none" ? "pri" : ""}`} disabled={!!busy} onClick={() => invite(p)}>{busy === p.id ? "Making the link…" : p.state === "invited" ? "Make a new invite" : "Invite"}</button>;
  const docs = people.flatMap((p) => p.docs.map((d) => ({ p, d })));
  return (
    <>
      {err && <p className="msg err" role="alert">{err}</p>}
      {docs.length > 0 && <div className="app-card" style={{ marginBottom: 18 }}><h2>Documents to check</h2><ul className="rq-mini" style={{ maxHeight: "none" }}>{docs.map(({ p, d }) => (
        <li key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}><span><b>{d.name}</b><small>{p.name}, sent {d.sent}</small></span><button className="app-btn sm" style={{ minHeight: 44 }} onClick={() => setDoc({ p, d })}>Check</button></li>
      ))}</ul></div>}
      <div className="rq-list sl" role="list">
        <div className="rq-head" aria-hidden="true">{["Staff", "Mobile number", "Staff app", "Last login", ""].map((h, n) => <span key={n}>{h}</span>)}</div>
        {people.map((p) => (
          <div className="rq-row" role="listitem" key={p.id}>
            <div className="rq-c"><Who p={p} /></div>
            <div className="rq-c">{p.phoneText || <span style={{ color: "var(--a-erf)" }}>No mobile number</span>}</div>
            <div className="rq-c st"><span className={`badge ${STATE[p.state][1]}`}>{STATE[p.state][0]}</span></div>
            <div className="rq-c seen muted">{p.seen || (p.state === "invited" ? "Not opened yet" : "Never")}</div>
            <div className="rq-c do"><div className="rq-acts">{actions(p)}</div></div>
          </div>
        ))}
      </div>
      {inv && <InviteDialog {...inv} business={business} close={() => setInv(null)} />}
      {ask && <Dialog title={ask.what === "reset" ? `Reset ${firstName(ask.p.name)}'s PIN?` : `Turn off the staff app for ${firstName(ask.p.name)}?`} close={() => setAsk(null)}>
        <Who p={ask.p} />
        <p className="rq-note">{ask.what === "reset" ? `You get a new link for ${firstName(ask.p.name)}. They open it and choose a new PIN. The old PIN works until then.` : `${firstName(ask.p.name)} is logged out at once and can't log in. Attendance and salary stay as they are. You can turn it on again later.`}</p>
        {err && <p className="msg err" role="alert">{err}</p>}
        <div className="rq-two"><button className="app-btn" onClick={() => setAsk(null)}>Cancel</button>
          {ask.what === "reset" ? <button className="app-btn pri" disabled={!!busy} onClick={() => invite(ask.p)}>Make the link</button> : <button className="app-btn rq-bad" disabled={!!busy} onClick={async () => { if (await run(ask.p, () => setApp(ask.p.id, false))) setAsk(null); }}>Turn off</button>}</div>
      </Dialog>}
      {doc && <DocDialog {...doc} close={() => setDoc(null)} />}
    </>
  );
}

function InviteDialog({ p, url, qr, business, close }: { p: Person; url: string; qr: string; business: string; close: () => void }) {
  const [copied, setCopied] = useState(false), name = firstName(p.name);
  const text = `Hi ${name}, open this link to use the ${business} staff app and set your PIN. It works for 24 hours and only once: ${url}`;
  const local = /^https?:\/\/(localhost|127\.)/.test(url);
  return (
    <Dialog title={`Invite ${p.name}`} close={close}>
      <p className="muted" style={{ margin: 0 }}>Ask {name} to scan this, or send the link. {name} opens it once and sets a PIN.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="rq-qr"><img src={qr} alt={`QR code of the invite for ${p.name}`} /></div>
      <div className="rq-copy"><input readOnly value={url} aria-label="Invite link" onFocus={(e) => e.target.select()} /><button className="app-btn" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* the link can still be selected by hand */ } }}>{copied ? "Copied" : "Copy"}</button></div>
      {local && <p className="rq-note warn">You are on localhost, so this link opens only on this computer. On the live site it opens on any phone.</p>}
      <a className="app-btn rq-yes" style={{ justifyContent: "center" }} href={`https://wa.me/${p.phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><PIcon name="chat" /> Send on WhatsApp</a>
      <p className="muted" style={{ margin: 0, textAlign: "center", fontSize: 14 }}>Send it only to {name}. Works for 24 hours and only once.</p>
    </Dialog>
  );
}

function DocDialog({ p, d, close }: { p: Person; d: DocToCheck; close: () => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [again, setAgain] = useState(false), [note, setNote] = useState("");
  const src = `/api/biz/staff-docs/${d.id}`;
  async function send(good: boolean) {
    setBusy(true); setErr("");
    try { const r = await checkDoc(d.id, good, note); if (r.error) setErr(r.error); else close(); } catch { setErr("Not saved. Check your internet and try again."); } finally { setBusy(false); }
  }
  return (
    <Dialog title="Check this document" close={close}>
      <Who p={p} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {d.pdf ? <a className="app-btn" style={{ justifyContent: "center" }} href={src} target="_blank" rel="noopener">Open the PDF</a> : <div className="rq-shot"><img src={src} alt={`${d.name} of ${p.name}`} /></div>}
      <dl className="rq-kv"><div><dt>Document</dt><dd>{d.name}</dd></div><div><dt>Sent</dt><dd>{d.sent}</dd></div></dl>
      {again && <label className="rq-lb">What is wrong with it? (optional)<textarea rows={2} maxLength={200} autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="The photo is not clear" /></label>}
      {err && <p className="msg err" role="alert">{err}</p>}
      {again ? <div className="rq-two"><button className="app-btn" disabled={busy} onClick={() => setAgain(false)}>Back</button><button className="app-btn rq-bad" disabled={busy} onClick={() => send(false)}>Ask for a new one</button></div>
        : <div className="rq-two"><button className="app-btn rq-no" disabled={busy} onClick={() => setAgain(true)}>Ask for a new one</button><button className="app-btn rq-yes" disabled={busy} onClick={() => send(true)}>Looks good</button></div>}
    </Dialog>
  );
}
