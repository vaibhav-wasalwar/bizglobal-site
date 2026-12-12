"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { hashPassword, randomDigits } from "@/lib/password";
import { emailOk, normalizeEmail, normalizePhone } from "@/lib/users";
import { audit, canEdit, requireTeam, type TeamMe } from "@/lib/team";
import { ACTIVITY_KINDS, fromLocalInput, isStage, LOST_REASONS, SOURCES, stageLabel } from "@/lib/leads";
import type { ActionState } from "@/app/app/actions";
import { canTouchLead, leadsOwnOnly } from "./data";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const idOrNull = (v: string) => (Number(v) > 0 ? Number(v) : null);

async function log(me: TeamMe, leadId: number, kind: string, body: string) {
  await requireSql()`INSERT INTO lead_activities (lead_id, actor_id, actor_name, kind, body) VALUES (${leadId}, ${me.id}, ${me.name}, ${kind}, ${body.slice(0, 2000)})`;
}

async function guard(id: number) {
  const t = await requireTeam();
  if (!canEdit(t.perms, "leads")) return { ...t, error: "Your role can only view leads." };
  if (id && !(await canTouchLead(t.me, t.perms, id))) return { ...t, error: "This lead isn't assigned to you." };
  return { ...t, error: "" };
}

function readLead(f: FormData) {
  const phoneRaw = str(f, "phone", 30);
  return {
    name: str(f, "name", 120), phoneRaw, phone: normalizePhone(phoneRaw) || "", email: normalizeEmail(str(f, "email", 160)),
    business: str(f, "business", 160), city: str(f, "city", 80), source: str(f, "source", 40), message: str(f, "message", 2000),
    plan: idOrNull(str(f, "plan_id")), value: Math.max(0, Math.min(10_000_000, Math.round(Number(str(f, "value")) || 0))),
    assigned: idOrNull(str(f, "assigned_to")), follow: fromLocalInput(str(f, "next_follow_up", 16)), followRaw: str(f, "next_follow_up", 16),
  };
}
function check(l: ReturnType<typeof readLead>) {
  if (!l.name) return "Please enter the contact's name.";
  if (!l.phone) return "Please enter a valid phone number.";
  if (l.email && !emailOk(l.email)) return "That email doesn't look right.";
  if (!SOURCES.some(([k]) => k === l.source)) return "Please choose where the lead came from.";
  if (l.followRaw && !l.follow) return "Follow-up date doesn't look right.";
  return "";
}

/** Add a lead by hand (phone call, field visit, referral…). */
export async function createLead(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, perms, error } = await guard(0);
  if (error) return { error };
  const l = readLead(f);
  const bad = check(l);
  if (bad) return { error: bad };
  // Own-only roles can only add leads for themselves.
  const assigned = leadsOwnOnly(perms) ? me.id : l.assigned;
  const sql = requireSql();
  const [dupe] = await sql`SELECT id, name FROM leads WHERE phone = ${l.phone} AND stage NOT IN ('won', 'lost') LIMIT 1`;
  if (dupe) return { error: `An open lead with this number already exists: ${dupe.name} (#${dupe.id}).` };
  const [row] = await sql`
    INSERT INTO leads (name, phone, email, business, city, source, message, plan_id, value, assigned_to, next_follow_up)
    VALUES (${l.name}, ${l.phone}, ${l.email}, ${l.business}, ${l.city}, ${l.source}, ${l.message}, ${l.plan}, ${l.value},
            (SELECT id FROM users WHERE id = ${assigned} AND kind = 'team'), ${l.follow})
    RETURNING id`;
  await log(me, Number(row.id), "system", "Lead added");
  await audit(me, "leads", "Added lead", l.business || l.name, l.phone, { lead_id: row.id });
  redirect(`/team/leads/${row.id}`);
}

/** Edit a lead's details, owner and next follow-up. */
export async function saveLead(_: ActionState, f: FormData): Promise<ActionState> {
  const id = Number(f.get("id")) || 0;
  const { me, perms, error } = await guard(id);
  if (error) return { error };
  const l = readLead(f);
  const bad = check(l);
  if (bad) return { error: bad };
  const sql = requireSql();
  const [old] = await sql`SELECT l.assigned_to, u.name AS assignee, l.next_follow_up FROM leads l LEFT JOIN users u ON u.id = l.assigned_to WHERE l.id = ${id}`;
  const assigned = leadsOwnOnly(perms) ? old.assigned_to : l.assigned;
  const [now] = await sql`
    UPDATE leads SET name = ${l.name}, phone = ${l.phone}, email = ${l.email}, business = ${l.business}, city = ${l.city}, source = ${l.source},
           message = ${l.message}, plan_id = ${l.plan}, value = ${l.value}, next_follow_up = ${l.follow}, updated_at = now(),
           assigned_to = (SELECT id FROM users WHERE id = ${assigned} AND kind = 'team')
    WHERE id = ${id}
    RETURNING (SELECT name FROM users WHERE id = leads.assigned_to) AS assignee`;
  if ((old.assignee ?? "") !== (now.assignee ?? "")) {
    await log(me, id, "assign", now.assignee ? `Assigned to ${now.assignee}` : "Unassigned");
    await audit(me, "leads", "Assigned lead", l.business || l.name, now.assignee ? `to ${now.assignee}` : "unassigned", { lead_id: id });
  }
  const oldF = old.next_follow_up ? (old.next_follow_up as Date).getTime() : 0;
  if ((l.follow?.getTime() ?? 0) !== oldF && l.follow) {
    await log(me, id, "system", `Follow-up set for ${l.follow.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`);
  }
  revalidatePath(`/team/leads/${id}`);
  return { ok: true, message: "Saved." };
}

/** Move a lead to another stage. Lost needs a reason. */
export async function moveStage(_: ActionState, f: FormData): Promise<ActionState> {
  const id = Number(f.get("id")) || 0;
  const { me, error } = await guard(id);
  if (error) return { error };
  const stage = str(f, "stage");
  if (!isStage(stage)) return { error: "Unknown stage." };
  const reason = str(f, "lost_reason", 120);
  if (stage === "lost" && !LOST_REASONS.includes(reason)) return { error: "Please choose why the lead was lost." };
  const sql = requireSql();
  const [old] = await sql`SELECT stage, name, business, business_id FROM leads WHERE id = ${id}`;
  if (old.stage === stage) return { ok: true, message: "Already in that stage." };
  if (old.business_id && stage !== "won") return { error: "This lead is already a business. It stays Won." };
  await sql`UPDATE leads SET stage = ${stage}, lost_reason = ${stage === "lost" ? reason : ""}, updated_at = now(),
                             next_follow_up = CASE WHEN ${stage} IN ('won', 'lost') THEN NULL ELSE next_follow_up END
            WHERE id = ${id}`;
  const text = `${stageLabel(String(old.stage))} → ${stageLabel(stage)}${stage === "lost" ? ` (${reason})` : ""}`;
  await log(me, id, "stage", text);
  await audit(me, "leads", "Lead stage", String(old.business || old.name), text, { lead_id: id });
  revalidatePath(`/team/leads/${id}`);
  return { ok: true, message: `Moved to ${stageLabel(stage)}.` };
}

/** Log a call, WhatsApp, meeting or note. Can also set the next follow-up in the same step. */
export async function addActivity(_: ActionState, f: FormData): Promise<ActionState> {
  const id = Number(f.get("id")) || 0;
  const { me, error } = await guard(id);
  if (error) return { error };
  const kind = str(f, "kind");
  const body = str(f, "body", 2000);
  if (!ACTIVITY_KINDS.some(([k]) => k === kind)) return { error: "Choose what happened." };
  if (!body) return { error: "Write a short note about it." };
  const followRaw = str(f, "next_follow_up", 16);
  const follow = fromLocalInput(followRaw);
  if (followRaw && !follow) return { error: "Follow-up date doesn't look right." };
  const sql = requireSql();
  await log(me, id, kind, body);
  await sql`UPDATE leads SET updated_at = now(),
              next_follow_up = CASE WHEN ${follow !== null} THEN ${follow} ELSE next_follow_up END,
              stage = CASE WHEN stage = 'new' AND ${kind} IN ('call', 'whatsapp', 'meeting') THEN 'contacted' ELSE stage END
            WHERE id = ${id}`;
  revalidatePath(`/team/leads/${id}`);
  return { ok: true, message: follow ? "Logged, and the next follow-up is set." : "Logged." };
}

/**
 * Won lead → a BizGlobal business: creates the business (14-day trial), the owner's login and links them.
 * The owner can sign in with a WhatsApp code on their number, or with the one-time password shown here.
 */
export async function convertLead(_: ActionState, f: FormData): Promise<ActionState> {
  const id = Number(f.get("id")) || 0;
  const { me, error } = await guard(id);
  if (error) return { error };
  const sql = requireSql();
  const [l] = await sql`SELECT * FROM leads WHERE id = ${id}`;
  if (!l) return { error: "Lead not found." };
  if (l.business_id) return { error: "This lead is already a business." };
  const name = str(f, "business_name", 160) || String(l.business || "").trim();
  if (!name) return { error: "Please enter the business name." };
  const email = normalizeEmail(String(l.email || ""));
  if (email) {
    const [taken] = await sql`SELECT 1 FROM users WHERE kind = 'business' AND lower(email) = ${email}`;
    if (taken) return { error: "A business login already uses this email. Clear the email on the lead, or use another one." };
  }
  const password = `BG-${randomDigits(6)}`;
  const hash = await hashPassword(password);
  const owner = Number(l.assigned_to) || me.id;
  const [b] = await sql`
    INSERT INTO businesses (name, city, phone, status, plan_id, trial_ends_on, sold_by, account_manager_id, lead_id)
    VALUES (${name}, ${l.city || ""}, ${l.phone}, 'trial', ${l.plan_id}, ((now() AT TIME ZONE 'Asia/Kolkata')::date + 14),
            ${owner}, ${owner}, ${id})
    RETURNING id`;
  await sql.transaction([
    sql`INSERT INTO users (kind, role, name, email, phone, password_hash, business_id)
        VALUES ('business', 'owner', ${l.name}, ${email || null}, ${l.phone}, ${hash}, ${b.id})`,
    sql`UPDATE leads SET stage = 'won', business_id = ${b.id}, next_follow_up = NULL, updated_at = now() WHERE id = ${id}`,
  ]);
  await log(me, id, "system", `Converted to business "${name}" with a 14-day trial`);
  await audit(me, "leads", "Lead won → business", name, `owner ${l.name} · +${l.phone}${email ? ` · ${email}` : ""} · 14-day trial`, { lead_id: id, business_id: b.id });
  // No revalidatePath here on purpose: re-rendering would replace this form and hide the one-time password below.
  return {
    ok: true,
    message: email
      ? `Business created with a 14-day trial. Owner signs in with ${email} and the one-time password ${password} (shown only now), or a WhatsApp code on +${l.phone}.`
      : `Business created with a 14-day trial. Owner signs in on the Business tab with a WhatsApp code sent to +${l.phone}.`,
  };
}
