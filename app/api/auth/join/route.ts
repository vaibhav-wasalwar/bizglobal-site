import { requireSql } from "@/lib/db";
import { fail, handler, ok, s, slow } from "@/lib/api";
import { hashPassword } from "@/lib/password";
import { emailOk, normalizeEmail, normalizePhone, passwordProblem, startUserSession } from "@/lib/users";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

// Staff join a business with the invite code the owner gave them.
export const POST = handler(async (body, req) => {
  const code = s(body.code, 40).toUpperCase().replace(/\s/g, "");
  const name = s(body.name, 120);
  const email = normalizeEmail(s(body.email));
  const phone = normalizePhone(s(body.phone, 30));
  const password = typeof body.password === "string" ? body.password : "";
  if (!code) return fail("Please enter your invite code.");
  if (!name) return fail("Please enter your name.");
  if (!emailOk(email)) return fail("Please enter a valid email.");
  const pwErr = passwordProblem(password);
  if (pwErr) return fail(pwErr);
  if (!allow(`join:${ipOf(req.headers)}`, 15, 15)) return fail(TOO_MANY, 429);

  const sql = requireSql();
  const [inv] = await sql`SELECT code, business_id FROM invites WHERE code = ${code} AND used_at IS NULL AND expires_at > now()`;
  if (!inv) { await slow(); return fail("This invite code is not valid or has expired. Ask your manager for a new one.", 404); }
  const [exists] = await sql`SELECT 1 FROM users WHERE kind = 'business' AND lower(email) = ${email}`;
  if (exists) return fail("An account with this email already exists. Try signing in instead.", 409);

  const hash = await hashPassword(password);
  const [user] = await sql`
    INSERT INTO users (kind, role, name, email, phone, password_hash, business_id)
    VALUES ('business', 'staff', ${name}, ${email}, ${phone || null}, ${hash}, ${inv.business_id}) RETURNING id`;
  const [claimed] = await sql`UPDATE invites SET used_by = ${user.id}, used_at = now() WHERE code = ${code} AND used_at IS NULL RETURNING code`;
  if (!claimed) { await sql`DELETE FROM users WHERE id = ${user.id}`; return fail("This invite code was just used. Ask for a new one.", 409); }
  await startUserSession({ id: user.id, kind: "business" });
  return ok({ redirect: "/app" });
});
