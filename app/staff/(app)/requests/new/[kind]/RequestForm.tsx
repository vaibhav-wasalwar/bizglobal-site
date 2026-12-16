"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { addDay, dayName, days, daysBetween, monthOnly, range, rupees, type ReqKind } from "@/lib/portal-text";
import { leaveLeft, sendRequest } from "../../../../actions";
import { useSend } from "../../../../ui";
import PIcon from "@/components/PIcon";
import Link from "next/link";

export default function RequestForm({ kind, today, date, left, was, top }: { kind: ReqKind; today: string; date: string; left: number; was: { in: string; out: string }; top: React.ReactNode }) {
  const s = useSend(), router = useRouter();
  const [from, setFrom] = useState(date), [to, setTo] = useState(date), [paid, setPaid] = useState(true), [amount, setAmount] = useState("");
  const [balance, setBalance] = useState<Record<string, number>>({ [today.slice(0, 7)]: left });
  const [sent, setSent] = useState("");
  const ok = from && to && to >= from, n = ok ? daysBetween(from, to) : 0;
  const month = from.slice(0, 7), same = month === to.slice(0, 7);
  useEffect(() => {
    if (kind !== "leave" || !/^\d{4}-\d{2}$/.test(month) || month in balance) return;
    let live = true;
    leaveLeft(month).then((v) => { if (live) setBalance((b) => ({ ...b, [month]: v })); }).catch(() => {});
    return () => { live = false; };
  }, [kind, month, balance]);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await s.run(() => sendRequest(f));
    if (r) { setSent(kind === "leave" ? `Leave, ${range(from, to)}.` : kind === "half_day" ? `Half day, ${dayName(from)}.` : kind === "advance" ? `Advance of ${rupees(Number(amount) || 0)}.` : kind === "correction" ? `Correction for ${dayName(from)}.` : "Your message."); window.scrollTo(0, 0); }
  }
  if (sent) return (
    <div className="sa-emp"><div className="sa-ic"><PIcon name="ok" size={32} /></div><h2>Request sent</h2><p className="mu">{sent} You will see the answer in this app.</p>
      <Link className="sa-btn pri" href="/staff/requests">See my requests</Link><Link className="sa-btn" href="/staff">Go to home</Link></div>
  );
  const have = balance[month];
  return (
    <form className="sa-form" onSubmit={send}>
      <input type="hidden" name="kind" value={kind} />
      {kind === "leave" && <>
        <div className="sa-two"><label>From<input type="date" name="from" required min={addDay(today, -7)} value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} /></label>
          <label>To<input type="date" name="to" required min={from} value={to} onChange={(e) => setTo(e.target.value)} /></label></div>
        <fieldset><legend>Type</legend><div className="sa-seg"><label><input type="radio" name="paid" value="yes" checked={paid} onChange={() => setPaid(true)} /><span>Paid</span></label><label><input type="radio" name="paid" value="no" checked={!paid} onChange={() => setPaid(false)} /><span>Unpaid</span></label></div></fieldset>
        {n > 0 && (!paid ? <p className="sa-note">{days(n)} without pay.</p> : !same ? <p className="sa-note">{days(n)}. Paid leave is counted for each month, and days above it are unpaid.</p> : have === undefined ? <p className="sa-note">{days(n)}. Checking your paid leave…</p>
          : <p className={`sa-note ${n > have ? "warn" : ""}`}>{days(n)}. You have {have} paid {have === 1 ? "leave" : "leaves"} left in {monthOnly(month)}{n > have ? `, so ${days(n - have)} will be unpaid.` : "."}</p>)}
      </>}
      {kind === "half_day" && <>
        <label>Date<input type="date" name="from" required min={addDay(today, -7)} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <fieldset><legend>Which half will you be off?</legend><div className="sa-seg"><label><input type="radio" name="half" value="first" /><span>First half</span></label><label><input type="radio" name="half" value="second" defaultChecked /><span>Second half</span></label></div></fieldset>
      </>}
      {kind === "advance" && <label>How much do you need? (₹)<input name="amount" inputMode="numeric" required maxLength={9} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} style={{ fontSize: "1.7rem", fontWeight: 800 }} placeholder="0" /></label>}
      {kind === "correction" && <label>Date<input type="date" name="from" required max={today} value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value) router.replace(`?date=${e.target.value}`); }} /></label>}
      {top}
      {kind === "correction" && <div className="sa-two"><label>I came at<input type="time" name="in" defaultValue={was.in} /></label><label>I left at<input type="time" name="out" defaultValue={was.out} /></label></div>}
      <label>{kind === "other" ? "What do you need?" : kind === "correction" ? "What happened?" : "Reason"}<textarea name="reason" maxLength={500} rows={kind === "other" ? 6 : 3} placeholder={kind === "other" ? "Write to your owner" : "Write a short reason"} /></label>
      {s.error && <p className="sa-note bad" role="alert">{s.error}</p>}
      <button className="sa-btn pri" disabled={s.busy}>{s.busy ? "Sending…" : s.error.startsWith("Not sent.") ? "Try again" : "Send request"}</button>
    </form>
  );
}
