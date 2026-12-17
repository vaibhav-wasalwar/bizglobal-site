import { cookies } from "next/headers";
import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { COOKIE, verifySession } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { emailOk, normalizeEmail, normalizePhone, passwordProblem } from "@/lib/users";
import { audit, isLeadRole, isRole, roleLabel } from "@/lib/team";

async function isAdmin() {
  return verifySession((await cookies()).get(COOKIE)?.value);
}

// Super admin adds a BizGlobal team login.
export const POST = handler(async (body) => {
  if (!(await isAdmin())) return fail("Not allowed.", 403);
  const name = s(body.name, 120);
  const email = normalizeEmail(s(body.email));
  const phone = s(body.phone, 30) ? normalizePhone(s(body.phone, 30)) : "";
  const password = typeof body.password === "string" ? body.password : "";
  const role = s(body.role);
  if (!isRole(role)) return fail("Please choose a role.");
  if (!name) return fail("Please enter a name.");
  if (!emailOk(email)) return fail("Please enter a valid email.");
  if (s(body.phone, 30) && !phone) return fail("That phone number doesn't look right.");
  const pwErr = passwordProblem(password);
  if (pwErr) return fail(pwErr);
  const sql = requireSql();
  const [exists] = await sql`SELECT 1 FROM users WHERE kind = 'team' AND lower(email) = ${email}`;
  if (exists) return fail("A team login with this email already exists.", 409);
  const pick = isLeadRole(role) ? 0 : Number(body.manager_id) || 0;
  if (pick) {
    const [m] = await sql`SELECT 1 FROM users WHERE id = ${pick} AND kind = 'team' AND role = 'manager'`;
    if (!m) return fail("Please choose a manager from the list.");
  }
  await sql`INSERT INTO users (kind, role, name, email, phone, password_hash, manager_id)
            VALUES ('team', ${role}, ${name}, ${email}, ${phone || null}, ${await hashPassword(password)}, ${pick || null})`;
  await audit({ id: null, name: "Super admin", role: "admin" }, "team", "Added member", name, `${roleLabel(role)} · ${email}`);
  return ok();
});

// Switch a team login on or off.
export const PATCH = handler(async (body) => {
  if (!(await isAdmin())) return fail("Not allowed.", 403);
  const id = Number(body.id);
  if (!Number.isInteger(id)) return fail("Missing id.");
  const sql = requireSql();
  // Switching off also bumps the session version, which signs the member out everywhere.
  const [row] = await sql`UPDATE users SET active = ${!!body.active}, session_version = session_version + 1 WHERE id = ${id} AND kind = 'team' RETURNING name`;
  if (row) await audit({ id: null, name: "Super admin", role: "admin" }, "team", body.active ? "Switched member on" : "Switched member off", row.name);
  return row ? ok() : fail("Not found.", 404);
});
