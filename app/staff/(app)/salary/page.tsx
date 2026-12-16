import { redirect } from "next/navigation";
import PIcon from "@/components/PIcon";
import { requireSql } from "@/lib/db";
import { requireStaff } from "@/lib/staff-session";
import { payFor, today } from "@/lib/portal";
import { MODES, monthName, monthOnly, rupees, shortDay } from "@/lib/portal-text";
import { Badge, Empty, Head, KV, Row } from "../../bits";

export const metadata = { title: "Salary" };

export default async function Salary() {
  const me = await requireStaff();
  if (!me.salaryOn) redirect("/staff");
  const month = today().slice(0, 7);
  const [pay, slips] = await Promise.all([payFor(me.business_id, me.id, month),
    requireSql()`SELECT month, amount, mode, paid_on::text AS paid_on FROM salary_payments WHERE staff_id = ${me.id} ORDER BY month DESC LIMIT 36`]);
  return (
    <>
      <Head title="Salary" />
      <div className="sa-grid">
        {pay && !pay.paid && <section className="sa-card"><div className="sa-sp"><h2>{monthOnly(month)} so far</h2><Badge>Not final</Badge></div>
          <div className="sa-big" style={{ fontSize: "2.2rem", margin: "8px 0 12px" }}>{rupees(pay.earned - pay.advance)}</div>
          <KV rows={[[`Earned (${pay.paid_days} paid ${pay.paid_days === 1 ? "day" : "days"})`, rupees(pay.earned)], ["Advance taken", pay.advance ? `− ${rupees(pay.advance)}` : rupees(0)]]} /></section>}
        {slips.length === 0 ? <Empty icon="rupee" title="No salary slips yet" text="Your first slip will come here after your owner pays your salary." /> : (
          <section className="sa-card"><h2 style={{ marginBottom: 6 }}>Salary slips</h2><ul className="sa-list">{slips.map((s) => (
            <li key={s.month}><Row href={`/staff/salary/${s.month}`} title={monthName(String(s.month))} sub={`Paid ${shortDay(String(s.paid_on))} · ${MODES[s.mode] ?? s.mode}`}><b>{rupees(Number(s.amount))}</b><PIcon name="right" size={18} /></Row></li>
          ))}</ul></section>
        )}
      </div>
    </>
  );
}
