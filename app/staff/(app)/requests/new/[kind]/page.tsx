import { notFound } from "next/navigation";
import { requireSql } from "@/lib/db";
import { isDay } from "@/lib/staff";
import { requireStaff } from "@/lib/staff-session";
import { advanceMonth, leaveFor, payFor, today } from "@/lib/portal";
import { addDay, ATT, clock, dayName, isKind, KIND, monthOnly, rupees } from "@/lib/portal-text";
import { Badge, Empty, Head, KV } from "../../../../bits";
import RequestForm from "./RequestForm";

export const metadata = { title: "New request" };
const TITLE = { leave: "Ask for leave", half_day: "Ask for a half day", advance: "Ask for an advance", correction: "Correct attendance", other: "Other request", profile: "" };

export default async function NewRequest({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ date?: string }> }) {
  const [me, { kind }, sp] = await Promise.all([requireStaff(), params, searchParams]);
  if (!isKind(kind) || kind === "profile") notFound();
  const now = today(), back = "/staff/requests";
  if (!me.settings.kinds[kind].on || (kind === "advance" && !me.salaryOn)) return <><Head title={TITLE[kind]} back={back} /><Empty icon={KIND[kind].icon} title="Not available" text="Your owner has switched this request off. Please talk to them." /></>;
  const date = sp.date && isDay(sp.date) && sp.date <= now ? sp.date : kind === "correction" ? addDay(now, -1) : now;
  let top: React.ReactNode = null, was = { in: "", out: "" }, left = 0;
  if (kind === "leave") left = (await leaveFor(me.id, now.slice(0, 7), me.settings, me.since)).left;
  if (kind === "advance") {
    const [p, m] = await Promise.all([payFor(me.business_id, me.id), advanceMonth(me.id)]);
    top = <><section className="sa-card"><KV rows={[["Earned so far", rupees(p?.earned ?? 0)], ["Advance already taken", rupees(p?.advance ?? 0)]]} /></section><p className="mu sm">This will be cut from your {monthOnly(m)} salary.</p></>;
  }
  if (kind === "correction") {
    const [a] = await requireSql()`SELECT status, check_in, check_out FROM attendance WHERE staff_id = ${me.id} AND date = ${date}::date`;
    was = { in: String(a?.check_in || ""), out: String(a?.check_out || "") };
    top = <section className="sa-card sa-sp"><div><span className="mu sm">Recorded now, {dayName(date)}</span><br /><b>{was.in ? `In ${clock(was.in)}` : "No check in"} · {was.out ? `Out ${clock(was.out)}` : "no check out"}</b></div><Badge tone={a ? ATT[a.status].tone : "n"}>{a ? ATT[a.status].label : "Not marked"}</Badge></section>;
  }
  return (
    <>
      <Head title={TITLE[kind]} back={back} />
      <div className="sa-narrow"><RequestForm key={date} kind={kind} today={now} date={date} left={left} was={was} top={top} /></div>
    </>
  );
}
