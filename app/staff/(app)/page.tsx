import Link from "next/link";
import PIcon from "@/components/PIcon";
import { requireSql } from "@/lib/db";
import { docTypes } from "@/lib/staff";
import { requireStaff } from "@/lib/staff-session";
import { leaveFor, payFor, today, toReq } from "@/lib/portal";
import { ATT, clock, dayName, firstName, hours, initials, KIND, reqLine, rupees, worked } from "@/lib/portal-text";
import { Badge, Counts, Row } from "../bits";

export const metadata = { title: { absolute: "Home | Staff app" } };

export default async function Home() {
  const me = await requireStaff();
  const sql = requireSql(), now = today(), month = now.slice(0, 7);
  const [[t], counts, leave, pay, waiting, types, have] = await Promise.all([
    sql`SELECT a.status, a.check_in, a.check_out, r.kind, r.decided_by_name AS by FROM attendance a LEFT JOIN staff_requests r ON r.id = a.request_id WHERE a.staff_id = ${me.id} AND a.date = ${now}::date`,
    sql`SELECT status, count(*)::int AS n FROM attendance WHERE staff_id = ${me.id} AND to_char(date, 'YYYY-MM') = ${month} GROUP BY status`,
    leaveFor(me.id, month, me.settings, me.since),
    me.salaryOn ? payFor(me.business_id, me.id, month) : null,
    sql`SELECT r.*, from_date::text AS from, to_date::text AS to FROM staff_requests r WHERE staff_id = ${me.id} AND status = 'pending' ORDER BY created_at DESC LIMIT 3`,
    docTypes(me.business_id),
    sql`SELECT doc_type_id FROM staff_documents WHERE staff_id = ${me.id} AND status = 'current' AND check_status <> 'again'`,
  ]);
  const need = types.filter((d) => d.required), missing = need.filter((d) => !have.some((h) => Number(h.doc_type_id) === d.id)).length;
  const off = t && (t.status === "leave" || (t.status === "absent" && t.kind === "leave"));
  const ci = String(t?.check_in || ""), co = String(t?.check_out || "");
  const badge = !t ? <Badge>Not checked in</Badge> : off ? <Badge tone="b">On leave</Badge> : ci && co ? <Badge tone="g">Day complete</Badge> : ci ? <Badge tone="g">Checked in</Badge> : <Badge tone={ATT[t.status].tone}>{ATT[t.status].label}</Badge>;
  return (
    <>
      <header className="sa-hd"><div><h1>Hello, {firstName(me.name)}</h1><span className="mu sm">{[me.role, me.business].filter(Boolean).join(" · ")}</span></div>
        <Link href="/staff/notices" className="sa-ib" aria-label={me.unread ? `Notifications, ${me.unread} new` : "Notifications"}><PIcon name="bell" size={25} />{me.unread > 0 && <span className="dot" />}</Link>
        <Link href="/staff/profile" className="sa-av" aria-label="My profile">{initials(me.name)}</Link></header>
      <div className="sa-grid">
        <div className="sa-col">
          <section className="sa-card">
            <div className="sa-sp" style={{ marginBottom: 12 }}><h2>Today, {dayName(now)}</h2>{badge}</div>
            {off ? <p className="mu">{t.status === "leave" ? "Paid" : "Unpaid"} leave{t.by ? `, approved by ${t.by}` : ""}.</p>
              : !t ? <p className="mu">Check in at the restaurant when you arrive. Your time will show here.</p> : <>
              <div className="sa-two"><div><span className="mu sm">Check in</span><div className="sa-big" style={{ fontSize: "1.5rem" }}>{ci ? clock(ci) : "No record"}</div></div>
                <div><span className="mu sm">Check out</span><div className="sa-big" style={{ fontSize: "1.5rem", color: co ? undefined : "var(--mu)" }}>{co ? clock(co) : "Not yet"}</div></div></div>
              {ci && co && <p className="mu sm" style={{ marginTop: 8 }}>{hours(worked(ci, co))} today</p>}</>}
          </section>
          <section className="sa-card"><div className="sa-sp" style={{ marginBottom: 8 }}><h2>This month</h2><Link className="sa-link" href="/staff/attendance">See calendar</Link></div>
            <Counts c={Object.fromEntries(counts.map((c) => [c.status, c.n]))} /></section>
          <div className={me.salaryOn ? "sa-two" : ""}>
            <Link href="/staff/leave" className="sa-card" style={{ display: "block" }}><span className="mu sm">Paid leave left</span><div className="sa-big" style={{ fontSize: "1.4rem" }}>{leave.left} of {leave.allowed}</div></Link>
            {me.salaryOn && <Link href="/staff/salary" className="sa-card" style={{ display: "block" }}><span className="mu sm">Earned so far</span><div className="sa-big" style={{ fontSize: "1.4rem" }}>{rupees(pay?.earned ?? 0)}</div></Link>}
          </div>
        </div>
        <div className="sa-col">
          {missing > 0 && <section className="sa-card"><Row href="/staff/documents" icon="file" title="Add your documents" sub={`${need.length - missing} of ${need.length} uploaded`}><PIcon name="right" /></Row></section>}
          <section className="sa-card"><div className="sa-sp" style={{ marginBottom: 6 }}><h2>Waiting for approval</h2><Link className="sa-link" href="/staff/requests">See all</Link></div>
            {waiting.length === 0 ? <p className="mu">Nothing is waiting.</p> : <ul className="sa-list">{waiting.map(toReq).map((r) => <li key={r.id}><Row href={`/staff/requests/${r.id}`} icon={KIND[r.kind].icon} title={KIND[r.kind].label} sub={reqLine(r)}><Badge>Pending</Badge></Row></li>)}</ul>}
            <Link className="sa-btn pri" style={{ marginTop: 12 }} href="/staff/requests?new=1"><PIcon name="plus" /> New request</Link></section>
        </div>
      </div>
    </>
  );
}
