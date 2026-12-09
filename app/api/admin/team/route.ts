import { cookies } from "next/headers";
import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { COOKIE, verifySession } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { emailOk, normalizeEmail, normalizePhone, passwordProblem } from "@/lib/users";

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
  const role = s(body.role) === "manager" ? "manager" : "member";
  if (!name) return fail("Please enter a name.");
  if (!emailOk(email)) return fail("Please enter a valid email.");
  if (s(body.phone, 30) && !phone) return fail("That phone number doesn't look right.");
  const pwErr = passwordProblem(password);
  if (pwErr) return fail(pwErr);
  const sql = requireSql();
  const [exists] = await sql`SELECT 1 FROM users WHERE kind = 'team' AND lower(email) = ${email}`;
  if (exists) return fail("A team login with this email already exists.", 409);
  await sql`INSERT INTO users (kind, role, name, email, phone, password_hash)
            VALUES ('team', ${role}, ${name}, ${email}, ${phone || null}, ${await hashPassword(password)})`;
  return ok();
});

// Switch a team login on or off.
export const PATCH = handler(async (body) => {
  if (!(await isAdmin())) return fail("Not allowed.", 403);
  const id = Number(body.id);
  if (!Number.isInteger(id)) return fail("Missing id.");
  const sql = requireSql();
  const [row] = await sql`UPDATE users SET active = ${!!body.active} WHERE id = ${id} AND kind = 'team' RETURNING id`;
  return row ? ok() : fail("Not found.", 404);
});
