"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { canEdit, requireTeam } from "@/lib/team";
import { isCategory, isPriority, isTicketStatus, slaHours, ticketStatusLabel } from "@/lib/tickets";
import type { ActionState } from "@/app/app/actions";
import { canTouchTicket } from "./data";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

async function guard(id: number) {
  const t = await requireTeam();
  if (!canEdit(t.perms, "tickets")) return { ...t, error: "Your role can only view tickets." };
  if (id && !(await canTouchTicket(t.me, t.perms, id))) return { ...t, error: "This ticket is assigned to someone else." };
  return { ...t, error: "" };
}

/** The team logs a ticket for a business (e.g. after a phone call). */
export async function createTicket(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, error, perms } = await guard(0);
  if (error) return { error };
  const bid = Number(str(f, "business_id"));
  const category = str(f, "category", 30), priority = str(f, "priority", 20);
  const subject = str(f, "subject", 160), body = str(f, "body", 5000);
  if (!(bid > 0)) return { error: "Choose the business." };
  if (!isCategory(category)) return { error: "Choose what it's about." };
  if (!isPriority(priority)) return { error: "Choose the priority." };
  if (subject.length < 4) return { error: "Write a short subject." };
  if (body.length < 4) return { error: "Describe the problem." };
  // Own-only roles take the ticket themselves; others can pick anyone.
  const assign = perms.tickets === "own" ? me.id : Number(str(f, "assigned_to")) || null;
  const sql = requireSql();
  const [biz] = await sql`SELECT id FROM businesses WHERE id = ${bid}`;
  if (!biz) return { error: "Business not found." };
  const [t] = await sql`
    INSERT INTO tickets (business_id, raised_by, raised_by_name, source, category, subject, priority, assigned_to, last_from, reply_due_at)
    VALUES (${bid}, ${me.id}, ${me.name}, 'team', ${category}, ${subject}, ${priority},
            (SELECT id FROM users WHERE id = ${assign} AND kind = 'team'), 'business', now() + make_interval(hours => ${slaHours(priority)}))
    RETURNING id`;
  await sql`INSERT INTO ticket_messages (ticket_id, author_kind, author_id, author_name, body) VALUES (${t.id}, 'team', ${me.id}, ${me.name}, ${`Logged by the team: ${body}`})`;
  redirect(`/team/tickets/${t.id}`);
}

/** Reply to the business, or add an internal note only the team sees. */
export async function replyTicket(_: ActionState, f: FormData): Promise<ActionState> {
  const id = Number(str(f, "ticket_id"));
  const { me, error } = await guard(id);
  if (error) return { error };
  const body = str(f, "body", 5000);
  const internal = str(f, "kind") === "internal";
  const then = str(f, "then", 20);
  if (body.length < 2) return { error: "Write a message first." };
  const sql = requireSql();
  await sql`INSERT INTO ticket_messages (ticket_id, author_kind, author_id, author_name, body, internal) VALUES (${id}, 'team', ${me.id}, ${me.name}, ${body}, ${internal})`;
  if (internal) {
    await sql`UPDATE tickets SET updated_at = now() WHERE id = ${id}`;
  } else {
    const status = then === "solved" ? "solved" : then === "in_progress" ? "in_progress" : "waiting";
    await sql`UPDATE tickets SET last_from = 'team', reply_due_at = NULL, first_reply_at = coalesce(first_reply_at, now()),
                status = ${status}, solved_at = ${status === "solved" ? new Date() : null},
                assigned_to = coalesce(assigned_to, (SELECT id FROM users WHERE id = ${me.id} AND kind = 'team')), updated_at = now()
              WHERE id = ${id}`;
  }
  revalidatePath(`/team/tickets/${id}`);
  return { ok: true, message: internal ? "Note added (only the team sees it)." : then === "solved" ? "Reply sent and ticket marked solved." : "Reply sent. The business sees it on its Help page." };
}

/** Change status, priority, type or who it's assigned to. */
export async function updateTicket(_: ActionState, f: FormData): Promise<ActionState> {
  const id = Number(str(f, "ticket_id"));
  const { me, perms, error } = await guard(id);
  if (error) return { error };
  const status = str(f, "status", 20), priority = str(f, "priority", 20), category = str(f, "category", 30);
  if (!isTicketStatus(status) || !isPriority(priority) || !isCategory(category)) return { error: "Please check the choices." };
  const sql = requireSql();
  const [old] = await sql`SELECT status, priority, assigned_to, last_from, created_at FROM tickets WHERE id = ${id}`;
  // Own-only roles can take a ticket or hand it back, but not give it to someone else.
  let assign: number | null = Number(str(f, "assigned_to")) || null;
  if (perms.tickets === "own" && assign !== null && assign !== me.id) return { error: "You can only assign tickets to yourself." };
  if (assign) { const [u] = await sql`SELECT id FROM users WHERE id = ${assign} AND kind = 'team' AND active`; if (!u) assign = null; }
  // New priority while waiting for our reply: the reply time restarts from the new limit.
  const resetDue = old.priority !== priority && old.last_from === "business" && status !== "solved";
  await sql`UPDATE tickets SET status = ${status}, priority = ${priority}, category = ${category}, assigned_to = ${assign},
              solved_at = CASE WHEN ${status} = 'solved' THEN coalesce(solved_at, now()) ELSE NULL END,
              reply_due_at = CASE WHEN ${resetDue} THEN now() + make_interval(hours => ${slaHours(priority)}) ELSE reply_due_at END,
              updated_at = now()
            WHERE id = ${id}`;
  const changes = [
    old.status !== status && `status → ${ticketStatusLabel(status)}`,
    old.priority !== priority && `priority → ${priority}`,
    String(old.assigned_to ?? "") !== String(assign ?? "") && `assigned → ${assign ? ((await sql`SELECT name FROM users WHERE id = ${assign}`)[0]?.name ?? "") : "nobody"}`,
  ].filter(Boolean).join(", ");
  if (changes) await sql`INSERT INTO ticket_messages (ticket_id, author_kind, author_id, author_name, body, internal) VALUES (${id}, 'team', ${me.id}, ${me.name}, ${`Changed ${changes}`}, true)`;
  revalidatePath(`/team/tickets/${id}`);
  return { ok: true, message: changes ? `Saved: ${changes}.` : "Nothing changed." };
}
