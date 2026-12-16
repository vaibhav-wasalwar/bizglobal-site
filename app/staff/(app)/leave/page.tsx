import Link from "next/link";
import { requireStaff } from "@/lib/staff-session";
import { leaveFor, today } from "@/lib/portal";
import { addMonth, days, monthOnly } from "@/lib/portal-text";
import { Head, KV } from "../../bits";

export const metadata = { title: "Leave balance" };

export default async function Leave() {
  const me = await requireStaff(), month = today().slice(0, 7);
  const months = [0, -1, -2, -3].map((i) => addMonth(month, i)).filter((m) => m === month || m >= me.since.slice(0, 7));
  const [now, ...old] = await Promise.all(months.map((m) => leaveFor(me.id, m, me.settings, me.since)));
  return (
    <>
      <Head title="Leave balance" back="/staff" />
      <div className="sa-grid">
        <div className="sa-col">
          <section className="sa-card" style={{ textAlign: "center", padding: "26px 16px" }}><p className="mu">Paid leave left in {monthOnly(month)}</p><div className="sa-big" style={{ fontSize: "3.4rem", margin: "8px 0 2px" }}>{now.left}</div><p className="mu">of {days(now.allowed)}</p></section>
          <section className="sa-card"><KV rows={[["Used", days(now.used)], ["Waiting for approval", days(now.waiting)]]} /></section>
          {me.settings.kinds.leave.on && <Link className="sa-btn pri" href="/staff/requests/new/leave">Ask for leave</Link>}
        </div>
        <div className="sa-col">
          {old.length > 0 && <section className="sa-card"><h2 style={{ marginBottom: 12 }}>Earlier months</h2><KV rows={old.map((l) => [monthOnly(l.month), `${days(l.used)} used`])} /></section>}
          <p className="sa-note">{me.settings.carry ? "Paid leave you don't use moves to the next month, until the end of the year." : "Paid leave you don't use does not move to the next month."} Days above your paid leave are unpaid.</p>
        </div>
      </div>
    </>
  );
}
