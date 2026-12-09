import { requireSql } from "@/lib/db";
import { fail, handler, ok, s, slow } from "@/lib/api";
import { verifyPassword } from "@/lib/password";
import { normalizeEmail, startUserSession, type Kind } from "@/lib/users";

// Email + password sign-in for business and team accounts.
export const POST = handler(async (body) => {
  const kind = s(body.kind) as Kind;
  if (kind !== "business" && kind !== "team") return fail("Unknown account type.");
  const email = normalizeEmail(s(body.email));
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return fail("Please enter your email and password.");
  const sql = requireSql();
  const [user] = await sql`SELECT id, kind, password_hash, active FROM users WHERE kind = ${kind} AND lower(email) = ${email}`;
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    await slow();
    return fail("Wrong email or password.", 401);
  }
  if (!user.active) return fail("This account has been switched off. Please contact support.", 403);
  await startUserSession({ id: user.id, kind });
  return ok({ redirect: "/account" });
});
