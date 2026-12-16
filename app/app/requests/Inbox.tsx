"use client";
import Link from "next/link";
import { useState } from "react";
import PIcon from "@/components/PIcon";
import { KIND, STATUS, type ReqKind, type ReqStatus } from "@/lib/portal-text";
import { advanceGiven, answer, type Answer } from "./actions";
import Dialog from "./Dialog";

export type Item = {
  id: number; staffId: number; name: string; role: string; initials: string; kind: ReqKind; what: string; reason: string; status: ReqStatus; sent: string; by: string; at: string; note: string; can: boolean; given: string; date: string;
  know?: string; know2?: string; high?: boolean; facts?: [string, string][]; change?: [string, string, string][]; nowStatus?: string; effect?: string; warn?: string;
};
const SHORT: Partial<Record<ReqKind, string>> = { advance: "Advance", correction: "Correction", profile: "Details", other: "Message" };
const label = (k: ReqKind) => SHORT[k] ?? KIND[k].label;
const Who = ({ i }: { i: Item }) => <div className="rq-who"><span className="rq-av" aria-hidden="true">{i.initials}</span><span><Link href={`/app/staff/${i.staffId}`}><b>{i.name}</b></Link><small>{i.role}</small></span></div>;

export default function Inbox({ items, pending, filtered }: { items: Item[]; pending: boolean; filtered: boolean }) {
  const [pick, setPick] = useState<number[]>([]);
  const [ask, setAsk] = useState<{ list: Item[]; approve: boolean } | null>(null), [give, setGive] = useState<Item | null>(null);
  const [toast, setToast] = useState("");
  const open = items.filter((i) => i.status === "pending"), many = (i: Item) => i.can && i.kind !== "profile";
  const chosen = open.filter((i) => pick.includes(i.id) && many(i)), all = open.filter(many);
  if (!items.length) return (
    <div className="app-card rq-empty"><span className="rq-av big"><PIcon name="ok" size={32} /></span><h2>{filtered ? "Nothing matches" : pending ? "No requests waiting" : "Nothing here yet"}</h2>
      <p className="muted">{filtered ? "Try another type, person or month." : pending ? "You have answered everything. New requests from your staff will show here." : "Requests you answer will show here."}</p>
      {pending && !filtered && <Link className="app-btn sm" href="/app/staff/app">See who uses the staff app</Link>}</div>
  );
  const buttons = (i: Item) => (i.can ? <div className="rq-acts"><button className="app-btn rq-no" onClick={() => setAsk({ list: [i], approve: false })}>Reject</button><button className="app-btn rq-yes" onClick={() => setAsk({ list: [i], approve: true })}>Approve</button></div> : <span className="muted rq-small">Only the owner can answer</span>);
  return (
    <>
      {toast && <p className="msg ok" role="status">{toast}</p>}
      {pending && all.length > 1 && <div className="rq-bulk">
        <label className="check"><input type="checkbox" checked={chosen.length === all.length} onChange={(e) => setPick(e.target.checked ? all.map((i) => i.id) : [])} /> {chosen.length ? `${chosen.length} selected` : "Select all"}</label>
        {chosen.length > 0 && <div className="rq-acts"><button className="app-btn rq-no" onClick={() => setAsk({ list: chosen, approve: false })}>Reject {chosen.length}</button><button className="app-btn rq-yes" onClick={() => setAsk({ list: chosen, approve: true })}>Approve {chosen.length}</button></div>}
      </div>}
      <div className={`rq-list ${pending ? "pend" : "hist"}`} role="list">
        <div className="rq-head" aria-hidden="true">{(pending ? ["Staff", "Request", "When / how much", "Reason", "Good to know", ""] : ["Staff", "Request", "When / how much", "Status", "Answered by", "Note"]).map((h, n) => <span key={n}>{h}</span>)}</div>
        {items.map((i) => (
          <div className="rq-row" role="listitem" key={i.id}>
            <div className="rq-c who">{pending && all.length > 1 && <input type="checkbox" disabled={!many(i)} aria-label={`Select ${i.name}, ${label(i.kind)}`} checked={pick.includes(i.id)} onChange={(e) => setPick(e.target.checked ? [...pick, i.id] : pick.filter((x) => x !== i.id))} />}<Who i={i} /></div>
            <div className="rq-c kind"><span className={`badge ${KIND[i.kind].tone}`}>{label(i.kind)}</span></div>
            <div className="rq-c what"><b>{i.what}</b><small>Sent {i.sent}</small></div>
            {pending ? <>
              <div className="rq-c why">{i.reason || <span className="muted">No reason needed</span>}</div>
              <div className="rq-c know">{i.know && <b className={i.high ? "rq-high" : ""}>{i.know}</b>}{i.know2 && <small>{i.know2}</small>}</div>
              <div className="rq-c do">{buttons(i)}</div>
            </> : <>
              <div className="rq-c stat"><span className={`badge ${STATUS[i.status].tone}`}>{STATUS[i.status].label}</span>{i.given === "no" ? (i.can ? <button className="linkbtn rq-small" onClick={() => setGive(i)}>Mark money given</button> : <small>Money not given yet</small>) : i.given && <small>{i.given}</small>}</div>
              <div className="rq-c by">{i.status === "pending" ? <span className="muted">Waiting</span> : <>{i.by}<small>{i.at}</small></>}</div>
              <div className="rq-c why">{i.note || <span className="muted">{i.status === "pending" ? "" : "No note"}</span>}</div>
            </>}
          </div>
        ))}
      </div>
      {ask && <AnswerDialog {...ask} close={() => setAsk(null)} done={(t) => { setAsk(null); setPick([]); setToast(t); }} />}
      {give && <GiveDialog i={give} close={() => setGive(null)} done={() => { setGive(null); setToast("Marked as given. The Salary page counts it now."); }} />}
    </>
  );
}

const Modes = ({ mode, set }: { mode: string; set: (m: string) => void }) => <div className="rq-seg" role="radiogroup" aria-label="Paid by">{[["cash", "Cash"], ["upi", "UPI"], ["bank", "Bank"]].map(([k, l]) => <button type="button" role="radio" aria-checked={mode === k} key={k} className={mode === k ? "on" : ""} onClick={() => set(k)}>{l}</button>)}</div>;

function AnswerDialog({ list, approve, close, done }: { list: Item[]; approve: boolean; close: () => void; done: (t: string) => void }) {
  const i = list[0], one = list.length === 1, name = i.name.split(" ")[0];
  const [note, setNote] = useState(""), [paid, setPaid] = useState(true), [mode, setMode] = useState("cash"), [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const thing = { leave: "leave", half_day: "half day", advance: "advance", correction: "correction", profile: "", other: "request" }[i.kind];
  async function send() {
    setBusy(true); setErr("");
    const a: Answer = { approve, note, ...(one && i.kind === "advance" ? { paid, mode } : {}), ...(status ? { status } : {}) };
    try {
      const r = await answer(list.map((x) => x.id), a);
      if (r.error && !r.done) setErr(r.error);
      else done(`${r.done} ${r.done === 1 ? "request" : "requests"} ${approve ? "approved" : "rejected"}.${r.error ? ` ${r.error}` : ""}`);
    } catch { setErr("Not saved. Check your internet and try again."); } finally { setBusy(false); }
  }
  const adv = list.filter((x) => x.kind === "advance").length;
  return (
    <Dialog title={one ? (approve ? (i.kind === "profile" ? "Save these new details?" : `Approve this ${thing}?`) : `Reject this ${thing || "change"}?`) : `${approve ? "Approve" : "Reject"} ${list.length} requests?`} close={close}>
      {one ? <>
        <Who i={i} />
        <dl className="rq-kv">
          {i.kind !== "profile" && i.kind !== "other" && <div><dt>{i.kind === "advance" ? "Amount" : "Date"}</dt><dd>{i.what}</dd></div>}
          {i.reason && <div><dt>{i.kind === "other" ? "Message" : "Reason"}</dt><dd>{i.reason}</dd></div>}
          {approve && i.facts?.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          {i.change?.map(([k, a, b]) => <div key={k}><dt>{k}</dt><dd><span className="old">{a} → </span>{b}</dd></div>)}
          {approve && i.kind === "correction" && <div><dt>Status</dt><dd className="rq-st"><span className="old">{i.nowStatus} → </span><select aria-label="Status after the correction" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">By hours worked</option><option value="present">Present</option><option value="half">Half day</option></select></dd></div>}
        </dl>
        {approve && i.kind === "advance" && <div className="rq-paid"><label className="check"><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> Money given today</label>{paid && <Modes mode={mode} set={setMode} />}</div>}
        {approve && i.kind === "advance" && !paid && <p className="rq-note">It counts on the Salary page only after you mark the money as given.</p>}
        {approve && i.warn && <p className="rq-note warn">{i.warn}</p>}
        {approve && i.effect && <p className="rq-note">{i.effect}</p>}
        {!approve && <p className="rq-note">Nothing changes in attendance or salary. {name} will see your answer in the app.</p>}
      </> : <>
        <ul className="rq-mini">{list.map((x) => <li key={x.id}><b>{x.name}</b> <span className="muted">{label(x.kind)}, {x.what}</span>{approve && x.warn && <small className="rq-high">{x.warn}</small>}</li>)}</ul>
        {approve && adv > 0 && <p className="rq-note warn">{adv === 1 ? "The advance is" : `${adv} advances are`} approved as “money not given yet”. Mark the money as given under Approved.</p>}
      </>}
      <label className="rq-lb">Note (optional)<textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={`${one ? name : "Staff"} will see this note`} /></label>
      {err && <p className="msg err" role="alert">{err}</p>}
      <div className="rq-two"><button className="app-btn" onClick={close} disabled={busy}>Cancel</button><button className={`app-btn ${approve ? "rq-yes" : "rq-bad"}`} onClick={send} disabled={busy}>{busy ? "Saving…" : approve ? "Approve" : "Reject"}</button></div>
    </Dialog>
  );
}

function GiveDialog({ i, close, done }: { i: Item; close: () => void; done: () => void }) {
  const [mode, setMode] = useState("cash"), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function send() {
    setBusy(true); setErr("");
    try { const r = await advanceGiven(i.id, mode); if (r.done) done(); else setErr(r.error || "Not saved."); } catch { setErr("Not saved. Check your internet and try again."); } finally { setBusy(false); }
  }
  return (
    <Dialog title="Mark the money as given?" close={close}>
      <Who i={i} /><dl className="rq-kv"><div><dt>Amount</dt><dd>{i.what}</dd></div></dl><Modes mode={mode} set={setMode} />
      <p className="rq-note">This only records it. From now on it is cut from the salary.</p>
      {err && <p className="msg err" role="alert">{err}</p>}
      <div className="rq-two"><button className="app-btn" onClick={close} disabled={busy}>Cancel</button><button className="app-btn rq-yes" onClick={send} disabled={busy}>{busy ? "Saving…" : "Yes, given"}</button></div>
    </Dialog>
  );
}
