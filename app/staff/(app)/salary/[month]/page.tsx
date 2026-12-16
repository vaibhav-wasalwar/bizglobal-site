import { notFound, redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { daysInMonth } from "@/lib/biz";
import { requireStaff } from "@/lib/staff-session";
import { payFor } from "@/lib/portal";
import { days, MODES, monthName, rupees } from "@/lib/portal-text";
import { longDay } from "@/lib/staff";
import { Badge, Head, KV } from "../../../bits";
import SlipButtons from "./SlipButtons";

export const metadata = { title: "Salary slip" };

export default async function Slip({ params }: { params: Promise<{ month: string }> }) {
  const [me, { month }] = await Promise.all([requireStaff(), params]);
  if (!me.salaryOn) redirect("/staff");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) notFound();
  const [[p], row] = await Promise.all([
    requireSql()`SELECT gross, bonus, deductions, advances, amount, mode, paid_on::text AS paid_on FROM salary_payments WHERE staff_id = ${me.id} AND month = ${month}`,
    payFor(me.business_id, me.id, month),
  ]);
  if (!p || !row) notFound();
  const paidOn = `${longDay(String(p.paid_on))} · ${MODES[p.mode] ?? p.mode}`;
  const lines: [string, string][] = [["Monthly salary", rupees(row.monthly)], ["Paid days", `${row.paid_days} of ${daysInMonth(month)}`], ["Earned", rupees(Number(p.gross))], ["Bonus", `+ ${rupees(Number(p.bonus))}`], ["Advance taken", `− ${rupees(Number(p.advances))}`], ["Deductions", `− ${rupees(Number(p.deductions))}`]];
  const count = `${row.present} present · ${days(row.half).replace(" day", " half day")} · ${row.leave} leave · ${row.absent} absent`;
  return (
    <>
      <Head title={monthName(month)} back="/staff/salary" />
      <div className="sa-col sa-narrow">
        <section className="sa-card"><div className="sa-sp"><span className="mu">Amount paid</span><Badge tone="g">Paid</Badge></div><div className="sa-big" style={{ fontSize: "2.4rem", margin: "6px 0" }}>{rupees(Number(p.amount))}</div><p className="mu sm">{paidOn}</p></section>
        <section className="sa-card"><KV rows={lines} /></section>
        <section className="sa-card sm"><b>Days</b><p className="mu">{count}</p></section>
        <SlipButtons business={me.business} name={me.name} role={me.role} month={monthName(month)} lines={lines} count={count} amount={rupees(Number(p.amount))} paidOn={paidOn} />
      </div>
    </>
  );
}
