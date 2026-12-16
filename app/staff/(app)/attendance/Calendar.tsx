"use client";
import Link from "next/link";
import { useState } from "react";
import { ATT, clock, dayName, hours, when, worked } from "@/lib/portal-text";
import { Sheet } from "../../ui";

export type Day = { d: number; status: string; in: string; out: string; kind: string; by: string; at: string };

export default function Calendar({ month, today, count, days, canFix }: { month: string; today: string; count: number; days: Day[]; canFix: boolean }) {
  const [open, setOpen] = useState(0);
  const by = new Map(days.map((d) => [d.d, d]));
  const blanks = (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  const iso = (d: number) => `${month}-${String(d).padStart(2, "0")}`;
  const label = (x?: Day) => (!x ? "Not marked" : x.status === "absent" && x.kind === "leave" ? "Unpaid leave" : ATT[x.status].label);
  const x = by.get(open), date = open ? iso(open) : "", past = date && date <= today;
  const forgot = x && x.in && !x.out && date < today;
  return (
    <>
      <div className="sa-cal">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <small key={d}>{d}</small>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => i + 1).map((d) => (
          <button key={d} type="button" className={`${by.get(d)?.status ?? ""}${iso(d) === today ? " today" : ""}`} aria-label={`${dayName(iso(d))}, ${label(by.get(d))}`} onClick={() => setOpen(d)}>{d}</button>
        ))}
      </div>
      {open > 0 && (
        <Sheet close={() => setOpen(0)} title={<div className="sa-sp"><h2>{dayName(date)}</h2><span style={{ display: "flex", gap: 6 }}>{x?.kind === "correction" && <span className="sa-bg">Edited</span>}<span className={`sa-bg ${x ? ATT[x.status].tone : "n"}`}>{label(x)}</span></span></div>}>
          {past && <dl className="sa-kv">
            <div><dt>Check in</dt><dd>{x?.in ? clock(x.in) : "No record"}</dd></div>
            <div><dt>Check out</dt><dd className={forgot ? "red" : ""}>{x?.out ? clock(x.out) : date === today && x?.in ? "Not yet" : "No record"}</dd></div>
            {x?.in && x?.out && <div><dt>Hours</dt><dd>{hours(worked(x.in, x.out))}</dd></div>}
          </dl>}
          {!past && !x && <p className="mu">This day has not come yet.</p>}
          {x?.kind && x.by && <p className="sa-note">{x.kind === "correction" ? `${x.by} changed this day on ${when(x.at)}, after your request.` : `${x.by} approved your request on ${when(x.at)}.`}</p>}
          {forgot && x.kind !== "correction" && <p className="sa-note warn">No check out that day. Ask for a correction so your hours are right.</p>}
          {past && canFix && <Link className="sa-btn pri" href={`/staff/requests/new/correction?date=${date}`}>Something wrong? Ask for a correction</Link>}
          <button className="sa-btn" onClick={() => setOpen(0)}>Close</button>
        </Sheet>
      )}
    </>
  );
}
