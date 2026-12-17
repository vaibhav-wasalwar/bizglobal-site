import Link from "next/link";
import { requireSql } from "@/lib/db";
import { canEdit, requirePerm } from "@/lib/team";
import { ago } from "@/lib/monitor";
import { categoryLabel, dueIn, lateBy, priorityLabel, priorityTone, replyLate, ticketStatusLabel, ticketStatusTone } from "@/lib/tickets";
import { ticketsOwnOnly } from "./data";

export const metadata = { title: "Support tickets" };
type R = Record<string, unknown>;
const FILTERS = [["open", "Open"], ["mine", "Mine"], ["unassigned", "Not assigned"], ["us", "Waiting on us"], ["waiting", "Waiting on business"], ["solved", "Solved"], ["all", "All"]] as const;

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const [{ me, perms }, sp] = await Promise.all([requirePerm("tickets"), searchParams]);
  const f = FILTERS.some(([k]) => k === sp.f) ? sp.f! : "open";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const own = ticketsOwnOnly(perms);
  const meId = me.id ?? -1;
  const sql = requireSql();
  const [rows, [c]] = await Promise.all([
    sql`SELECT t.*, b.name AS biz_name, u.name AS assignee
        FROM tickets t JOIN businesses b ON b.id = t.business_id LEFT JOIN users u ON u.id = t.assigned_to
        WHERE (${!own} OR t.assigned_to IS NULL OR t.assigned_to = ${meId})
          AND CASE ${f}
            WHEN 'open' THEN t.status <> 'solved'
            WHEN 'mine' THEN t.assigned_to = ${meId} AND t.status <> 'solved'
            WHEN 'unassigned' THEN t.assigned_to IS NULL AND t.status <> 'solved'
            WHEN 'us' THEN t.status <> 'solved' AND t.last_from = 'business'
            WHEN 'waiting' THEN t.status = 'waiting'
            WHEN 'solved' THEN t.status = 'solved'
            ELSE true END
          AND (${q} = '' OR t.subject ILIKE ${"%" + q + "%"} OR b.name ILIKE ${"%" + q + "%"} OR t.number ILIKE ${"%" + q + "%"})
        ORDER BY (t.status = 'solved'), (t.last_from = 'business' AND t.reply_due_at < now()) DESC,
                 CASE t.priority WHEN 'urgent' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END, t.updated_at DESC
        LIMIT 300` as Promise<R[]>,
    sql`SELECT count(*) FILTER (WHERE status <> 'solved')::int AS open,
               count(*) FILTER (WHERE status <> 'solved' AND assigned_to IS NULL)::int AS unassigned,
               count(*) FILTER (WHERE status <> 'solved' AND assigned_to = ${meId})::int AS mine,
               count(*) FILTER (WHERE status <> 'solved' AND last_from = 'business')::int AS us,
               count(*) FILTER (WHERE status = 'waiting')::int AS waiting,
               count(*) FILTER (WHERE status <> 'solved' AND last_from = 'business' AND reply_due_at < now())::int AS late,
               count(*) FILTER (WHERE status = 'solved' AND solved_at > now() - interval '7 days')::int AS solved_week,
               round(avg(extract(epoch FROM first_reply_at - created_at)) FILTER (WHERE first_reply_at > now() - interval '30 days') / 60)::int AS avg_first_min
        FROM tickets WHERE ${!own} OR assigned_to IS NULL OR assigned_to = ${meId}` as Promise<R[]>,
  ]);
  const count: Record<string, number> = { open: c.open as number, mine: c.mine as number, unassigned: c.unassigned as number, us: c.us as number, waiting: c.waiting as number };
  const avg = Number(c.avg_first_min ?? 0);
  const avgText = c.avg_first_min == null ? "no replies yet" : `avg first reply ${avg >= 60 ? `${Math.floor(avg / 60)} h ${avg % 60} m` : `${avg} min`}`;

  return (
    <>
      <div className="app-top">
        <div>
          <h1>Support tickets</h1>
          <p className="muted" style={{ margin: 0 }}>Problems raised by businesses from their Help page, or logged by the team after a call.{own ? " You see tickets assigned to you and ones nobody has taken yet." : ""}</p>
        </div>
        {canEdit(perms, "tickets") && <Link href="/team/tickets/new" className="app-btn pri">+ New ticket</Link>}
      </div>

      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Open tickets</div><div className="v">{Number(c.open)}</div><div className="s">{Number(c.unassigned)} not assigned yet</div></div>
        <div className="app-card stat"><div className="k">Waiting on us</div><div className="v">{Number(c.us)}</div><div className="s">business wrote last</div></div>
        <div className="app-card stat"><div className="k">Past reply time</div><div className="v">{Number(c.late)}</div><div className="s"><span className={`badge ${Number(c.late) ? "r" : "n"}`}>urgent 4 h · normal 24 h · low 72 h</span></div></div>
        <div className="app-card stat"><div className="k">Solved this week</div><div className="v">{Number(c.solved_week)}</div><div className="s">{avgText}</div></div>
      </div>

      <div className="row-between" style={{ alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div className="chips">{FILTERS.map(([k, l]) => <Link key={k} href={`/team/tickets?f=${k}`} className={f === k ? "on" : ""}>{l}{k in count ? ` (${count[k]})` : ""}</Link>)}</div>
        <form className="mon-tools" action="/team/tickets" style={{ margin: 0 }}>
          <input type="hidden" name="f" value={f} />
          <input name="q" defaultValue={q} placeholder="Search ticket, subject, business" />
        </form>
      </div>

      <div className="app-card">
        {rows.length === 0 ? <p className="muted" style={{ textAlign: "center", padding: "36px 0" }}>{f === "open" ? "No open tickets. 🎉" : "No tickets here."}</p> : (
          <div className="mon-scroll"><table className="mon-table">
            <thead><tr><th>#</th><th>Subject</th><th>Business</th><th>Type</th><th>Priority</th><th>Status</th><th>Assigned</th><th>Updated</th></tr></thead>
            <tbody>{rows.map((t) => {
              const late = replyLate(t);
              const waitingUs = t.status !== "solved" && t.last_from === "business";
              return (
                <tr key={String(t.id)}>
                  <td className="muted">{String(t.number)}</td>
                  <td><Link href={`/team/tickets/${t.id}`}><b>{String(t.subject)}</b></Link>
                    {late ? <><br /><span className="m5-sla">reply overdue by {lateBy(t.reply_due_at as Date)}</span></>
                      : waitingUs && t.reply_due_at ? <><br /><span className="m5-sla ok">reply within {dueIn(t.reply_due_at as Date)}</span></> : null}</td>
                  <td>{String(t.biz_name)}</td>
                  <td className="muted">{categoryLabel(String(t.category))}</td>
                  <td><span className={`badge ${priorityTone(String(t.priority))}`}>{priorityLabel(String(t.priority))}</span></td>
                  <td><span className={`badge ${waitingUs && t.status !== "open" ? "o" : ticketStatusTone(String(t.status))}`}>{waitingUs && t.status !== "open" ? "Waiting on us" : ticketStatusLabel(String(t.status))}</span></td>
                  <td>{t.assignee ? String(t.assignee) : <span className="muted">—</span>}</td>
                  <td className="muted">{ago(t.updated_at as Date)}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
