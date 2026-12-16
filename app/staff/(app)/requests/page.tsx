import { requireSql } from "@/lib/db";
import { requireStaff } from "@/lib/staff-session";
import { toReq, type Req } from "@/lib/portal";
import { KIND, KINDS, reqLine, STATUS } from "@/lib/portal-text";
import { Badge, Empty, Head, Row } from "../../bits";
import NewRequest from "./NewRequest";

export const metadata = { title: "Requests" };

export default async function Requests({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const [me, sp] = await Promise.all([requireStaff(), searchParams]);
  const rows = (await requireSql()`SELECT r.*, from_date::text AS from, to_date::text AS to FROM staff_requests r WHERE staff_id = ${me.id} ORDER BY created_at DESC LIMIT 60`).map(toReq);
  const waiting = rows.filter((r) => r.status === "pending"), done = rows.filter((r) => r.status !== "pending");
  const kinds = KINDS.filter((k) => me.settings.kinds[k].on && k !== "profile" && (k !== "advance" || me.salaryOn));
  const list = (title: string, l: Req[]) => (
    <section className="sa-card"><h2 style={{ marginBottom: 6 }}>{title}</h2>
      {l.length === 0 ? <p className="mu">{title === "Waiting" ? "Nothing is waiting." : "No answers yet."}</p> : <ul className="sa-list">{l.map((r) => (
        <li key={r.id}><Row href={`/staff/requests/${r.id}`} icon={KIND[r.kind].icon} title={KIND[r.kind].label} sub={<>{r.kind === "other" ? r.reason.slice(0, 80) : reqLine(r)}{r.note && <><br />“{r.note}”</>}</>}><Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge></Row></li>
      ))}</ul>}</section>
  );
  return (
    <>
      <Head title="Requests" />
      {kinds.length > 0 && <NewRequest kinds={kinds} startOpen={!!sp.new} />}
      {rows.length === 0 ? <Empty icon="send" title="No requests yet" text="Ask for leave, a half day or an advance, or fix your attendance." /> : <div className="sa-grid">{list("Waiting", waiting)}{list("Answered", done)}</div>}
    </>
  );
}
