import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { fmtDate, requireBusiness } from "@/lib/biz";
import { businessStatus, categoryLabel } from "@/lib/tickets";
import ReplyBox from "@/components/TicketReplyBox";
import { businessReply, closeOwnTicket } from "../actions";

export const metadata = { title: "Support ticket" };
type R = Record<string, unknown>;

export default async function HelpTicketPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const [{ biz }, { id }, sp] = await Promise.all([requireBusiness(), params, searchParams]);
  const tid = Number(id);
  if (!Number.isInteger(tid) || tid <= 0) notFound();
  const sql = requireSql();
  const [[t], msgs] = await Promise.all([
    sql`SELECT * FROM tickets WHERE id = ${tid} AND business_id = ${biz.id}` as Promise<R[]>,
    sql`SELECT m.* FROM ticket_messages m JOIN tickets t ON t.id = m.ticket_id
        WHERE m.ticket_id = ${tid} AND t.business_id = ${biz.id} AND NOT m.internal ORDER BY m.created_at, m.id` as Promise<R[]>,
  ]);
  if (!t) notFound();
  const s = businessStatus(String(t.status), String(t.last_from));
  return (
    <>
      <div className="app-top">
        <div>
          <p style={{ margin: "0 0 4px" }}><Link href="/app/help" className="muted">← Help & support</Link></p>
          <h1>{String(t.subject)} <span className={`badge ${s.tone}`} style={{ verticalAlign: "middle" }}>{s.label}</span></h1>
          <p className="muted" style={{ margin: 0 }}>{String(t.number)} · {categoryLabel(String(t.category))} · {fmtDate(t.created_at)}</p>
        </div>
      </div>
      {sp.new && <div className="msg ok" style={{ marginBottom: 16 }}>Ticket {String(t.number)} sent. The BizGlobal team will reply on this page{t.priority === "urgent" ? " within 4 hours" : ""}.</div>}
      <div className="app-card" style={{ maxWidth: 820 }}>
        {msgs.map((m) => (
          <div key={String(m.id)} className={`m5-msg${m.author_kind === "business" ? " biz" : ""}`}>
            <div className="h"><b>{m.author_kind === "business" ? String(m.author_name || "You") : `${m.author_name} · BizGlobal support`}</b><span>{fmtDate(m.created_at)}</span></div>
            {String(m.body)}
          </div>
        ))}
        <ReplyBox action={businessReply} ticketId={tid} team={false} />
        {t.status === "solved" && <p className="muted" style={{ margin: "12px 0 0", fontSize: 14 }}>This ticket is solved. If the problem comes back, just reply above and it opens again.</p>}
        {t.status !== "solved" && (
          <div style={{ marginTop: 12, maxWidth: 260 }}>
            <ActionForm action={closeOwnTicket} submit="My problem is solved ✓" busyText="Saving…"><input type="hidden" name="ticket_id" value={tid} /></ActionForm>
          </div>
        )}
      </div>
    </>
  );
}
