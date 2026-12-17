"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireBusiness } from "@/lib/biz";
import { isCategory, isPriority, slaHours } from "@/lib/tickets";
import type { ActionState } from "../actions";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

/** A business raises a support ticket from its Help page. */
export async function raiseTicket(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireBusiness();
  const category = str(f, "category", 30), priority = str(f, "priority", 20);
  const subject = str(f, "subject", 160), link = str(f, "link", 500);
  let body = str(f, "body", 5000);
  if (!isCategory(category)) return { error: "Choose what it's about." };
  if (!isPriority(priority)) return { error: "Choose how urgent it is." };
  if (subject.length < 4) return { error: "Write a short subject, e.g. \"Bill print not coming\"." };
  if (body.length < 4) return { error: "Tell us a little about the problem." };
  if (link) {
    if (!/^https:\/\/\S+$/i.test(link)) return { error: "The screenshot link should start with https://" };
    body += `\n\nScreenshot: ${link}`;
  }
  const sql = requireSql();
  const [open] = await sql`SELECT count(*)::int AS n FROM tickets WHERE business_id = ${biz.id} AND status <> 'solved'`;
  if (Number(open.n) >= 10) return { error: "You already have 10 open tickets. Please reply on one of those, or wait for the team to solve them." };
  const [t] = await sql`
    INSERT INTO tickets (business_id, raised_by, raised_by_name, source, category, subject, priority, last_from, reply_due_at)
    VALUES (${biz.id}, ${me.id}, ${me.name || me.email || "Owner"}, 'business', ${category}, ${subject}, ${priority}, 'business',
            now() + make_interval(hours => ${slaHours(priority)}))
    RETURNING id`;
  await sql`INSERT INTO ticket_messages (ticket_id, author_kind, author_id, author_name, body) VALUES (${t.id}, 'business', ${me.id}, ${me.name || "Owner"}, ${body})`;
  redirect(`/app/help/${t.id}?new=1`);
}

/** The business replies on its ticket. A reply on a solved ticket opens it again. */
export async function businessReply(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireBusiness();
  const id = Number(str(f, "ticket_id"));
  const body = str(f, "body", 5000);
  if (body.length < 2) return { error: "Write a message first." };
  const sql = requireSql();
  const [t] = await sql`SELECT id, priority FROM tickets WHERE id = ${id} AND business_id = ${biz.id}`;
  if (!t) return { error: "Ticket not found." };
  await sql`INSERT INTO ticket_messages (ticket_id, author_kind, author_id, author_name, body) VALUES (${id}, 'business', ${me.id}, ${me.name || "Owner"}, ${body})`;
  await sql`UPDATE tickets SET last_from = 'business', reply_due_at = now() + make_interval(hours => ${slaHours(String(t.priority))}),
              status = CASE WHEN status IN ('waiting', 'solved') THEN 'open' ELSE status END, solved_at = NULL, updated_at = now()
            WHERE id = ${id}`;
  revalidatePath(`/app/help/${id}`);
  return { ok: true, message: "Sent. The BizGlobal team will reply here." };
}

/** The business says the problem is fixed. */
export async function closeOwnTicket(_: ActionState, f: FormData): Promise<ActionState> {
  const { biz } = await requireBusiness();
  const id = Number(str(f, "ticket_id"));
  const sql = requireSql();
  const [t] = await sql`UPDATE tickets SET status = 'solved', solved_at = now(), updated_at = now() WHERE id = ${id} AND business_id = ${biz.id} AND status <> 'solved' RETURNING id`;
  if (!t) return { error: "Ticket not found or already solved." };
  await sql`INSERT INTO ticket_messages (ticket_id, author_kind, author_name, body, internal) VALUES (${id}, 'business', 'System', 'The business marked this ticket as solved.', true)`;
  revalidatePath(`/app/help/${id}`);
  return { ok: true, message: "Marked as solved. Thank you!" };
}
