import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { fmtDate } from "@/lib/biz";
import { canEdit, canView, requirePerm, roleLabel } from "@/lib/team";
import { CATEGORIES, dueIn, lateBy, PRIORITIES, replyLate, TICKET_STATUSES } from "@/lib/tickets";
import { statusLabel, statusTone } from "../../businesses/data";
import { canTouchTicket, ticketsOwnOnly } from "../data";
import { replyTicket, updateTicket } from "../actions";
import ReplyBox from "@/components/TicketReplyBox";

export const metadata = { title: "Ticket" };
type R = Record<string, unknown>;

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ me, perms }, { id }] = await Promise.all([requirePerm("tickets"), params]);
  const tid = Number(id);
  if (!Number.isInteger(tid) || tid <= 0 || !(await canTouchTicket(me, perms, tid))) notFound();
  const sql = requireSql();
  const [[t], msgs, team] = await Promise.all([
    sql`SELECT t.*, b.name AS biz_name, b.status AS biz_status, b.phone AS biz_phone, b.city AS biz_city, p.name AS plan_name, am.name AS am_name,
               (SELECT count(*)::int FROM tickets x WHERE x.business_id = t.business_id AND x.id <> t.id) AS other_tickets,
               (SELECT count(*)::int FROM tickets x WHERE x.business_id = t.business_id AND x.id <> t.id AND x.status <> 'solved') AS other_open
        FROM tickets t JOIN businesses b ON b.id = t.business_id LEFT JOIN plans p ON p.id = b.plan_id LEFT JOIN users am ON am.id = b.account_manager_id
        WHERE t.id = ${tid}` as Promise<R[]>,
    sql`SELECT * FROM ticket_messages WHERE ticket_id = ${tid} ORDER BY created_at, id` as Promise<R[]>,
    sql`SELECT id, name, role FROM users WHERE kind = 'team' AND active ORDER BY name` as Promise<R[]>,
  ]);
  if (!t) notFound();
  const edit = canEdit(perms, "tickets");
  const own = ticketsOwnOnly(perms);
  const late = replyLate(t);
  const wa = t.biz_phone ? `https://wa.me/${t.biz_phone}?text=${encodeURIComponent(`Hi, this is ${me.name} from BizGlobal support about your ticket ${t.number}: ${t.subject}`)}` : null;

  return (
    <>
      <div className="app-top">
        <div>
          <p style={{ margin: "0 0 4px" }}><Link href="/team/tickets" className="muted">← Support tickets</Link></p>
          <h1>{String(t.number)} · {String(t.subject)}</h1>
          <p className="muted" style={{ margin: 0 }}>{String(t.biz_name)} · {t.source === "team" ? `logged by ${t.raised_by_name}` : `raised by ${t.raised_by_name || "the business"} from the Help page`} · {fmtDate(t.created_at)}
            {late ? <> · <span className="m5-sla">reply overdue by {lateBy(t.reply_due_at as Date)}</span></> : t.status !== "solved" && t.last_from === "business" && t.reply_due_at ? <> · reply within {dueIn(t.reply_due_at as Date)}</> : null}</p>
        </div>
      </div>

      <div className="m5-two">
        <div className="app-card">
          <h2>Conversation</h2>
          {msgs.map((m) => (
            <div key={String(m.id)} className={`m5-msg${m.internal ? " int" : m.author_kind === "business" ? " biz" : ""}`}>
              <div className="h"><b>{m.internal ? `Internal note · ${m.author_name}` : m.author_kind === "business" ? `${t.biz_name} · ${m.author_name}` : `${m.author_name} · BizGlobal`}</b>
                <span>{fmtDate(m.created_at)}{m.internal ? " · business can't see this" : ""}</span></div>
              {String(m.body)}
            </div>
          ))}
          {edit ? <ReplyBox action={replyTicket} ticketId={tid} team /> : <p className="muted">Your role can read tickets but not reply.</p>}
        </div>

        <div style={{ display: "grid", gap: 18 }}>
          <div className="app-card">
            <h2>Ticket</h2>
            {edit ? (
              <ActionForm action={updateTicket} submit="Save" resetOnSuccess={false}>
                <input type="hidden" name="ticket_id" value={tid} />
                <label>Status<select name="status" defaultValue={String(t.status)}>{TICKET_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label>Priority<select name="priority" defaultValue={String(t.priority)}>{PRIORITIES.map(([k, l, h]) => <option key={k} value={k}>{l} (reply in {h} h)</option>)}</select></label>
                <label>Assigned to<select name="assigned_to" defaultValue={String(t.assigned_to ?? "")}>
                  <option value="">Nobody yet</option>
                  {team.filter((u) => !own || Number(u.id) === me.id || String(u.id) === String(t.assigned_to ?? "")).map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.name)} · {roleLabel(String(u.role))}</option>)}
                </select></label>
                <label>Type<select name="category" defaultValue={String(t.category)}>{CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              </ActionForm>
            ) : <p className="muted">View only.</p>}
          </div>
          <div className="app-card">
            <h2>Business</h2>
            <table><tbody>
              <tr><td>Name</td><td><b>{String(t.biz_name)}</b>{t.biz_city ? <span className="muted"> · {String(t.biz_city)}</span> : null}</td></tr>
              <tr><td>Plan</td><td>{String(t.plan_name ?? "Not set")} <span className={`badge ${statusTone(String(t.biz_status))}`}>{statusLabel(String(t.biz_status))}</span></td></tr>
              <tr><td>Account mgr</td><td>{String(t.am_name ?? "Not set")}</td></tr>
              <tr><td>Other tickets</td><td>{Number(t.other_tickets)} ({Number(t.other_open)} open)</td></tr>
            </tbody></table>
            <p style={{ margin: "10px 0 0", display: "flex", gap: 8, flexWrap: "wrap" }}>
              {canView(perms, "dashboard") && <Link href={`/team/monitoring/${t.business_id}`} className="app-btn sm">Usage & health</Link>}
              {canView(perms, "businesses") && <Link href={`/team/businesses/${t.business_id}`} className="app-btn sm">Business page</Link>}
              {wa && <a href={wa} target="_blank" rel="noopener" className="app-btn sm">WhatsApp owner</a>}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
