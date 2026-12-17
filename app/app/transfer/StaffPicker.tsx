"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Branch, BranchStaff } from "@/lib/branches";
import { shiftStaff } from "./actions";

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const Avatar = ({ name }: { name: string }) => <span className="tr-av" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>;

/** Staff by branch: tick people, then shift them together. */
export default function StaffPicker({ branches, staff, edit, owner, today }: { branches: Branch[]; staff: BranchStaff[]; edit: boolean; owner: boolean; today: string }) {
  const [at, setAt] = useState(0); // 0 = all branches
  const [q, setQ] = useState("");
  const [ticked, setTicked] = useState<number[]>([]);
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState("");
  const label = (id: number) => branches.find((b) => b.id === id)?.name ?? "";
  const count = (id: number) => staff.filter((s) => s.now === id).length;
  const many = branches.length > 1, pick = edit && many;
  const t = q.trim().toLowerCase(), named = at || (many ? 0 : branches[0].id);
  const list = staff.filter((s) => (!at || s.now === at) && (!t || s.name.toLowerCase().includes(t) || s.role.toLowerCase().includes(t)));
  const chosen = staff.filter((s) => ticked.includes(s.id) && !s.open);
  const toggle = (id: number) => { setDone(""); setTicked((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id])); };

  return (
    <>
      {done && <div className="msg ok" role="status" style={{ marginBottom: 16 }}>{done}</div>}
      {many && (
        <div className="tr-br">
          {[{ id: 0, name: "All staff" }, ...branches].map((b) => (
            <button key={b.id} type="button" className={`app-card${at === b.id ? " on" : ""}`} aria-pressed={at === b.id} onClick={() => setAt(b.id)}>
              <span>{b.name}</span><b>{b.id ? count(b.id) : staff.length}</b><small className="muted">staff</small>
            </button>
          ))}
        </div>
      )}
      <div className="app-card tr-list">
        <div className="tr-h">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or role" aria-label="Search name or role" autoComplete="off" />
          {owner && named > 0 && <Link className="app-btn sm" href={`/app/transfer?rename=${named}`} scroll={false}>Rename {label(named)}</Link>}
        </div>
        {list.length === 0 && <p className="muted" style={{ margin: "14px 0" }}>{!staff.length ? "No staff yet. Add them in Staff & attendance first." : t ? `No staff found for “${q.trim()}”.` : "No staff at this branch now."}</p>}
        {list.map((s) => {
          const on = pick && chosen.includes(s);
          const who = <>
            {pick && <input type="checkbox" checked={on} disabled={!!s.open} onChange={() => toggle(s.id)} />}
            <Avatar name={s.name} />
            <span className="tr-n"><b>{s.name}</b>{s.role && <small className="muted">{s.role}</small>}</span>
          </>;
          return (
            <div key={s.id} className={`tr-row${on ? " sel" : ""}`}>
              {pick ? <label className="tr-who1">{who}</label> : <div className="tr-who1">{who}</div>}
              <span className="tr-b"><span className={`badge ${branches[0].id === s.now ? "n" : "b"}`}>{label(s.now)}</span>
                {s.open && <small className="muted">{s.open.running ? `Here till ${day(s.open.till!)}` : `Goes to ${label(s.open.to)} on ${day(s.open.from)}`}{edit && <> · <Link className="u" href="/app/transfer?tab=history">Change</Link></>}</small>}</span>
            </div>
          );
        })}
      </div>
      {pick && chosen.length > 0 && (
        <div className="tr-bar">
          <b>{chosen.length} selected</b><span className="muted">{chosen.map((s) => s.name).join(", ")}</span>
          <button type="button" className="app-btn sm" onClick={() => setTicked([])}>Clear</button>
          <button type="button" className="app-btn pri" onClick={() => setAsking(true)}>Shift to branch</button>
        </div>
      )}
      {asking && chosen.length > 0 && (
        <ShiftBox staff={chosen} branches={branches} label={label} count={count} today={today} close={() => setAsking(false)}
          saved={(m) => { setAsking(false); setTicked([]); setDone(m); window.scrollTo({ top: 0 }); }} />
      )}
    </>
  );
}

function ShiftBox({ staff, branches, label, count, today, close, saved }: {
  staff: BranchStaff[]; branches: Branch[]; label: (id: number) => string; count: (id: number) => number; today: string; close: () => void; saved: (message: string) => void;
}) {
  const homes = [...new Set(staff.map((s) => s.home))];
  const open = branches.filter((b) => !homes.includes(b.id)); // where none of them works already
  const [to, setTo] = useState(open.length === 1 ? open[0].id : 0);
  const [few, setFew] = useState(false);
  const [from, setFrom] = useState(today), [till, setTill] = useState(""), [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const title = `Shift ${staff.length === 1 ? staff[0].name : `${staff.length} staff`}`;
  const save = () => start(async () => {
    setError("");
    if (!to) return setError("Choose the branch to shift to.");
    if (few && !till) return setError("Pick the last day of the shift.");
    try {
      const r = await shiftStaff({ staff: staff.map((s) => s.id), to, from, till: few ? till : null, reason });
      if (r.ok) start(() => saved(r.message ?? "Saved.")); // together with the refreshed list
      else setError(r.error ?? "Something went wrong. Please try again.");
    } catch { setError("Couldn't save. Check your internet and try again."); }
  });
  return (
    <div className="modal-bg">
      <div className="modal tr-modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
        <h2>{title}</h2>
        <div className="tr-who">{staff.map((s) => <div key={s.id}><Avatar name={s.name} /><b>{s.name}</b><span className="muted">now at {label(s.now)}</span></div>)}</div>
        {open.length === 0 ? <>
          <p className="tr-note warn">These staff work at different branches, so no branch is new for all of them. Shift them one branch at a time.</p>
          <div className="tr-btns"><button type="button" className="app-btn" onClick={close}>Close</button></div>
        </> : (
          <form className="form" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <fieldset><legend>Shift to</legend>
              <div className="tr-pick">{open.map((b) => (
                <label key={b.id} className={to === b.id ? "on" : ""}><input type="radio" name="to" checked={to === b.id} onChange={() => setTo(b.id)} /><span><b>{b.name}</b><small className="muted">{count(b.id)} staff now</small></span></label>
              ))}</div></fieldset>
            <fieldset><legend>For how long?</legend>
              <div className="tr-seg">{[false, true].map((v) => (
                <label key={String(v)} className={few === v ? "on" : ""}><input type="radio" name="few" checked={few === v} onChange={() => setFew(v)} /><span>{v ? "Few days only" : "Permanent"}</span></label>
              ))}</div></fieldset>
            <div className="row">
              <label>From<input type="date" value={from} min={today} required onChange={(e) => setFrom(e.target.value)} /></label>
              {few && <label>Till<input type="date" value={till} min={from || today} required onChange={(e) => setTill(e.target.value)} /></label>}
            </div>
            <label>Reason (optional)<input value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder="Weekend rush, staff on leave…" /></label>
            <p className="tr-note">{few && till ? `After ${day(till)} they go back to ${homes.length === 1 ? label(homes[0]) : "their own branch"} on their own. ` : ""}Attendance, salary and documents stay as they are.</p>
            {error && <div className="msg err" role="alert">{error}</div>}
            <div className="tr-btns"><button type="button" className="app-btn" onClick={close}>Cancel</button><button className="app-btn pri" disabled={busy}>{busy ? "Saving…" : title}</button></div>
          </form>
        )}
      </div>
    </div>
  );
}
