"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireOwner } from "@/lib/biz";
import { hashPassword } from "@/lib/password";
import { emailOk, normalizeEmail, normalizePhone, passwordProblem } from "@/lib/users";
import { ACCESS, isLevel, levelLabel, levelOf, readAccess, switchOf, type AccessKey, type Level } from "@/lib/access";
import { isOn } from "@/lib/modules";
import { logActivity } from "@/lib/activity";
import type { ActionState } from "../actions";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const MAX_MANAGERS = 30;

/** The owner adds a store manager, or changes the login and access of one. */
export async function saveManager(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireOwner("team");
  const name = str(f, "name", 120), email = normalizeEmail(str(f, "email")), phoneRaw = str(f, "phone", 30);
  const password = String(f.get("password") ?? ""), active = f.get("active") === "on";
  const phone = phoneRaw ? normalizePhone(phoneRaw) : "";
  if (!name) return { error: "Please enter their name." };
  if (!emailOk(email)) return { error: "Please enter a valid email. They sign in with it." };
  if (phoneRaw && !phone) return { error: "That mobile number doesn't look right." };
  const id = /^\d{1,15}$/.test(str(f, "id")) ? Number(str(f, "id")) : 0;
  const problem = id && !password ? "" : passwordProblem(password);
  if (problem) return { error: problem };

  const sql = requireSql();
  const [old] = id ? await sql`SELECT id, name, email, active, staff_private, (SELECT jsonb_object_agg(module, level) FROM user_modules WHERE user_id = users.id) AS levels
    FROM users WHERE id = ${id} AND business_id = ${biz.id} AND kind = 'business' AND role <> 'owner'` : [];
  if (id && !old) return { error: "This login was not found." };
  const [taken] = await sql`SELECT 1 FROM users WHERE kind = 'business' AND lower(email) = ${email} AND id <> ${id}`;
  if (taken) return { error: "Another login already uses this email. Use a different one." };
  if (!id) {
    const [c] = await sql`SELECT count(*)::int AS n FROM users WHERE business_id = ${biz.id} AND kind = 'business' AND role <> 'owner'`;
    if (Number(c.n) >= MAX_MANAGERS) return { error: `You can have up to ${MAX_MANAGERS} store managers.` };
  }

  // Modules that are off for the business are not on the form, so they keep what they had.
  const before = { role: "manager", access: readAccess(old?.levels, old?.staff_private) };
  const next = {} as Record<AccessKey, Level>;
  for (const a of ACCESS) {
    const v = f.get(`m_${a.key}`);
    next[a.key] = isOn(biz.off_modules, switchOf(a.key)) && isLevel(v) ? v : levelOf(before, a.key);
  }
  const hash = password ? await hashPassword(password) : null;
  const rows = JSON.stringify(ACCESS.map((a) => ({ module: a.key, level: next[a.key] })));
  const priv = next.salary !== "none"; // kept in step, because waitingCount() in lib/portal.ts reads this switch
  let uid = id;
  try {
    // One statement, so a login never exists without its access. A new password or switching off signs them out everywhere.
    const [u] = id
      ? await sql`WITH u AS (UPDATE users SET name = ${name}, email = ${email}, phone = ${phone || null}, staff_private = ${priv}, password_hash = coalesce(${hash}::text, password_hash),
            session_version = session_version + CASE WHEN ${hash}::text IS NOT NULL OR (active AND NOT ${active}::boolean) THEN 1 ELSE 0 END,
            failed_logins = CASE WHEN ${hash}::text IS NULL THEN failed_logins ELSE 0 END, locked_until = CASE WHEN ${hash}::text IS NULL THEN locked_until END, active = ${active}::boolean
          WHERE id = ${id} AND business_id = ${biz.id} AND kind = 'business' AND role <> 'owner' RETURNING id),
        m AS (INSERT INTO user_modules (user_id, module, level, updated_by) SELECT u.id, x.module, x.level, ${me.id}::bigint FROM u, jsonb_to_recordset(${rows}::jsonb) AS x(module text, level text)
          ON CONFLICT (user_id, module) DO UPDATE SET level = excluded.level, updated_by = excluded.updated_by, updated_at = now())
        SELECT id FROM u`
      : await sql`WITH u AS (INSERT INTO users (kind, role, name, email, phone, password_hash, business_id, active, staff_private)
          VALUES ('business', 'manager', ${name}, ${email}, ${phone || null}, ${hash}, ${biz.id}, ${active}, ${priv}) RETURNING id),
        m AS (INSERT INTO user_modules (user_id, module, level, updated_by) SELECT u.id, x.module, x.level, ${me.id}::bigint FROM u, jsonb_to_recordset(${rows}::jsonb) AS x(module text, level text))
        SELECT id FROM u`;
    if (!u) return { error: "This login was not found." };
    uid = Number(u.id);
  } catch (e) {
    if (/duplicate key/i.test((e as Error).message)) return { error: "Another login already uses this email. Use a different one." };
    console.error("[team]", (e as Error).message);
    return { error: "Something went wrong. Please try again." };
  }
  if (!id) logActivity(me, "team", `Added store manager: ${name}`);
  else {
    const changed = ACCESS.filter((a) => next[a.key] !== levelOf(before, a.key)).map((a) => `${a.label}: ${levelLabel(next[a.key])}`);
    if (changed.length) logActivity(me, "team", `Changed access of ${name}. ${changed.join(", ")}`);
    if (!!old.active !== active) logActivity(me, "team", `Switched ${name}'s login ${active ? "on" : "off"}`);
    if (hash) logActivity(me, "team", `Set a new password for ${name}`);
    if (String(old.name) !== name || String(old.email) !== email) logActivity(me, "team", `Changed login details of ${name}`);
  }
  revalidatePath("/app/team", "layout");
  redirect(`/app/team?saved=${uid}`);
}
