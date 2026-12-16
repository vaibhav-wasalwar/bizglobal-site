import Link from "next/link";
import PIcon from "@/components/PIcon";
import { requireSql } from "@/lib/db";
import { daysInMonth } from "@/lib/biz";
import { requireStaff } from "@/lib/staff-session";
import { today } from "@/lib/portal";
import { addMonth, ATT, clock, dayName, monthName } from "@/lib/portal-text";
import { Badge, Counts, Head } from "../../bits";
import Calendar, { type Day } from "./Calendar";

export const metadata = { title: "Attendance" };

export default async function Attendance({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const [me, sp] = await Promise.all([requireStaff(), searchParams]);
  const now = today(), cur = now.slice(0, 7), next = addMonth(cur, 2);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month || "") && sp.month! <= next && sp.month! >= "2020-01" ? sp.month! : cur;
  const rows = await requireSql()`
    SELECT extract(day FROM a.date)::int AS d, a.status, a.check_in, a.check_out, r.kind, r.decided_by_name AS by, r.decided_at FROM attendance a LEFT JOIN staff_requests r ON r.id = a.request_id
    WHERE a.staff_id = ${me.id} AND to_char(a.date, 'YYYY-MM') = ${month}`;
  const days: Day[] = rows.map((r) => ({ d: Number(r.d), status: String(r.status), in: String(r.check_in || ""), out: String(r.check_out || ""), kind: String(r.kind || ""), by: String(r.by || ""), at: r.decided_at ? new Date(r.decided_at).toISOString() : "" }));
  const c: Record<string, number> = {};
  for (const d of days) c[d.status] = (c[d.status] || 0) + 1;
  const paid = (c.present || 0) + (c.leave || 0) + (c.half || 0) / 2;
  const t = month === cur ? days.find((d) => d.d === Number(now.slice(8))) : undefined;
  return (
    <>
      <Head title="Attendance" />
      <div className="sa-grid">
        <section className="sa-card" style={{ display: "grid", gap: 14 }}>
          <div className="sa-sp"><Link className="sa-ib" aria-label="Month before" href={`?month=${addMonth(month, -1)}`}><PIcon name="left" /></Link><h2>{monthName(month)}</h2>
            {month < next ? <Link className="sa-ib" aria-label="Next month" href={`?month=${addMonth(month, 1)}`}><PIcon name="right" /></Link> : <span className="sa-ib" />}</div>
          <Calendar key={month} month={month} today={now} count={daysInMonth(month)} days={days} canFix={me.settings.kinds.correction.on} />
          <p className="mu sm" style={{ textAlign: "center" }}>Tap a day to see its times</p>
        </section>
        <div className="sa-col">
          <section className="sa-card"><Counts c={c} /></section>
          {month === cur && <section className="sa-card sa-sp"><div><b>Today, {dayName(now)}</b><div className="mu sm">In {t?.in ? clock(t.in) : "not yet"} · Out {t?.out ? clock(t.out) : "not yet"}</div></div>{t && <Badge tone={ATT[t.status].tone}>{ATT[t.status].label}</Badge>}</section>}
          <section className="sa-card sa-sp"><span className="mu">Paid days</span><b>{paid} of {daysInMonth(month)}</b></section>
          <Link className="sa-btn" href="/staff/leave">See my paid leave</Link>
        </div>
      </div>
    </>
  );
}
