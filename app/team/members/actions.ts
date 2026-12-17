"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { emailOk, normalizeEmail, normalizePhone, passwordProblem } from "@/lib/users";
import {
  ACTION_PERMS, audit, canEdit, canManageMember, isActionPerm, isLeadRole, isRole, LEVEL_LABEL, LEVELS, loadMatrix, MODULE_PERMS, requireTeam, roleLabel, ROLES, type Role,
} from "@/lib/team";
import type { ActionState } from "@/app/app/actions";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

/** Add a team member, or change one (name, phone, role, on/off, new password). */
export async function saveMember(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, perms } = await requireTeam();
  if (!isLeadRole(me.role) || !canEdit(perms, "team")) return { error: "You can't change team members." };
  const id = Number(f.get("id")) || 0;
  const name = str(f, "name", 120);
  const email = normalizeEmail(str(f, "email"));
  const phoneRaw = str(f, "phone", 30);
  const phone = phoneRaw ? normalizePhone(phoneRaw) : "";
  const role = str(f, "role");
  const password = String(f.get("password") ?? "");
  const active = f.get("active") === "on";
  if (!name) return { error: "Please enter a name." };
  if (!emailOk(email)) return { error: "Please enter a valid email." };
  if (phoneRaw && !phone) return { error: "That WhatsApp number doesn't look right." };
  if (!isRole(role)) return { error: "Please choose a role." };
  if (isLeadRole(role) && me.role !== "admin") return { error: `Only the super admin can give the ${roleLabel(role)} role.` };
  if (password && passwordProblem(password)) return { error: passwordProblem(password) };
  const sql = requireSql();
  const [dupe] = await sql`SELECT id FROM users WHERE kind = 'team' AND lower(email) = ${email} AND id <> ${id}`;
  if (dupe) return { error: "Another team login already uses this email." };

  // Whose team they are in. The super admin picks it; a manager's new members join their own team.
  let managerId: number | null = null;
  if (me.role === "admin") {
    const pick = Number(f.get("manager_id")) || 0;
    if (pick && !isLeadRole(role)) {
      const [m] = await sql`SELECT id FROM users WHERE id = ${pick} AND kind = 'team' AND role = 'manager' AND id <> ${id}`;
      if (!m) return { error: "Please choose a manager from the list." };
      managerId = Number(m.id);
    }
  } else managerId = me.id;

  if (!id) {
    if (!password) return { error: "Please set a starting password (8 characters or more)." };
    await sql`INSERT INTO users (kind, role, name, email, phone, password_hash, manager_id)
              VALUES ('team', ${role}, ${name}, ${email}, ${phone || null}, ${await hashPassword(password)}, ${managerId})`;
    await audit(me, "team", "Added member", name, `${roleLabel(role)} · ${email}`);
    revalidatePath("/team", "layout");
    return { ok: true, message: `${name} can now sign in on the BizGlobal team tab. Share the password with them privately.` };
  }

  const [old] = await sql`SELECT name, email, phone, role, active, manager_id FROM users WHERE id = ${id} AND kind = 'team'`;
  if (!old) return { error: "That member no longer exists." };
  if (!canManageMember(me, perms, old as { role: unknown; manager_id: unknown })) return { error: isLeadRole(old.role) ? `Only the super admin can change a ${roleLabel(old.role).toLowerCase()}.` : "This person is not in your team." };
  if (me.role !== "admin") managerId = old.manager_id ? Number(old.manager_id) : null; // only the super admin moves people between teams
  if (id === me.id && (!active || role !== old.role)) return { error: "You can't switch off or change the role of your own login." };
  const signOut = old.active !== active || !!password;
  await sql`UPDATE users SET name = ${name}, email = ${email}, phone = ${phone || null}, role = ${role}, active = ${active}, manager_id = ${managerId},
              password_hash = COALESCE(${password ? await hashPassword(password) : null}, password_hash),
              failed_logins = 0, locked_until = NULL,
              session_version = session_version + ${signOut ? 1 : 0}
            WHERE id = ${id} AND kind = 'team'`;
  if (old.role !== role) await audit(me, "team", "Changed role", name, `${roleLabel(old.role)} → ${roleLabel(role)}`);
  if (Number(old.manager_id || 0) !== (managerId ?? 0)) await audit(me, "team", "Changed manager", name, managerId ? "Moved to another manager's team" : "No manager");
  if (old.active !== active) await audit(me, "team", active ? "Switched member on" : "Switched member off", name, active ? "Can sign in again" : "All sessions signed out");
  if (password) await audit(me, "team", "Reset password", name, "All sessions signed out");
  if (old.name !== name || old.email !== email || (old.phone || "") !== phone) await audit(me, "team", "Edited member", name, "Name, email or WhatsApp number");
  revalidatePath("/team", "layout");
  redirect("/team/members?saved=1");
}

/** Super admin only: save the permission matrix. Only changed cells are written and logged. */
export async function savePermissions(_: ActionState, f: FormData): Promise<ActionState> {
  const { me } = await requireTeam();
  if (me.role !== "admin") return { error: "Only the super admin can change permissions." };
  const matrix = await loadMatrix();
  const sql = requireSql();
  let changed = 0;
  for (const role of ROLES.filter((r) => r !== "admin") as Exclude<Role, "admin">[]) {
    for (const p of [...MODULE_PERMS, ...ACTION_PERMS]) {
      const v = str(f, `p.${role}.${p.key}`);
      const okValues: readonly string[] = isActionPerm(p.key) ? ["yes", "no"] : p.key === "team" && !isLeadRole(role) ? ["view", "none"] : LEVELS;
      if (!okValues.includes(v) || matrix[role][p.key] === v) continue;
      await sql`INSERT INTO role_permissions (role, action, level, updated_by) VALUES (${role}, ${p.key}, ${v}, ${me.id})
                ON CONFLICT (role, action) DO UPDATE SET level = EXCLUDED.level, updated_by = EXCLUDED.updated_by, updated_at = now()`;
      await audit(me, "team", "Changed permission", `${roleLabel(role)} role`, `${p.label}: ${LEVEL_LABEL[matrix[role][p.key]]} → ${LEVEL_LABEL[v]}`);
      changed++;
    }
  }
  revalidatePath("/team", "layout");
  return changed ? { ok: true, message: `Saved ${changed} change${changed === 1 ? "" : "s"}. They apply straight away.` } : { ok: true, message: "Nothing changed." };
}

/** Unlock a login that was locked after too many wrong passwords. */
export async function unlockMember(f: FormData) {
  const { me, perms } = await requireTeam();
  const id = Number(f.get("id")) || 0;
  const [m] = await requireSql()`SELECT role, manager_id FROM users WHERE id = ${id} AND kind = 'team'`;
  if (!m || !canManageMember(me, perms, m as { role: unknown; manager_id: unknown })) return;
  const [u] = await requireSql()`UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ${id} AND kind = 'team' RETURNING name`;
  if (u) await audit(me, "security", "Unlocked login", u.name);
  revalidatePath("/team/members");
}
