import Link from "next/link";
import { redirect } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { canEdit, requirePerm, roleLabel } from "@/lib/team";
import { CATEGORIES, PRIORITIES } from "@/lib/tickets";
import { createTicket } from "../actions";
import { ticketsOwnOnly } from "../data";

export const metadata = { title: "New ticket" };
type R = Record<string, unknown>;

export default async function NewTicketPage({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const [{ perms }, sp] = await Promise.all([requirePerm("tickets"), searchParams]);
  if (!canEdit(perms, "tickets")) redirect("/team/tickets");
  const sql = requireSql();
  const [businesses, team] = await Promise.all([
    sql`SELECT id, name, city FROM businesses WHERE status <> 'cancelled' ORDER BY name` as Promise<R[]>,
    sql`SELECT id, name, role FROM users WHERE kind = 'team' AND active ORDER BY name` as Promise<R[]>,
  ]);
  return (
    <>
      <div className="app-top">
        <div>
          <p style={{ margin: "0 0 4px" }}><Link href="/team/tickets" className="muted">← Support tickets</Link></p>
          <h1>New ticket</h1>
          <p className="muted" style={{ margin: 0 }}>Log a problem a business told you about on a call or WhatsApp. They will see it on their Help page.</p>
        </div>
      </div>
      <div className="app-card" style={{ maxWidth: 720 }}>
        <ActionForm action={createTicket} submit="Create ticket" busyText="Creating…">
          <label>Business<select name="business_id" defaultValue={sp.b ?? ""} required>
            <option value="">Choose…</option>
            {businesses.map((b) => <option key={String(b.id)} value={String(b.id)}>{String(b.name)}{b.city ? ` · ${b.city}` : ""}</option>)}
          </select></label>
          <div className="row">
            <label>What is it about?<select name="category" defaultValue="pos">{CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label>Priority<select name="priority" defaultValue="normal">{PRIORITIES.map(([k, l, h]) => <option key={k} value={k}>{l} (reply in {h} h)</option>)}</select></label>
          </div>
          <label>Subject<input name="subject" maxLength={160} required placeholder="e.g. Bill print not coming on thermal printer" /></label>
          <label>What did they say?<textarea name="body" rows={5} maxLength={5000} required /></label>
          {!ticketsOwnOnly(perms) && (
            <label>Assign to<select name="assigned_to" defaultValue="">
              <option value="">Nobody yet</option>
              {team.map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.name)} · {roleLabel(String(u.role))}</option>)}
            </select></label>
          )}
        </ActionForm>
      </div>
    </>
  );
}
