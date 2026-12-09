import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { hashPassword, sha256 } from "@/lib/password";
import { passwordProblem } from "@/lib/users";

export const POST = handler(async (body) => {
  const token = s(body.token, 100);
  const password = typeof body.password === "string" ? body.password : "";
  const pwErr = passwordProblem(password);
  if (pwErr) return fail(pwErr);
  const sql = requireSql();
  const [row] = await sql`
    UPDATE password_resets SET used_at = now()
    WHERE token_hash = ${sha256(token)} AND used_at IS NULL AND expires_at > now()
    RETURNING user_id`;
  if (!row) return fail("This reset link is not valid or has expired. Please ask for a new one.", 400);
  await sql`UPDATE users SET password_hash = ${await hashPassword(password)} WHERE id = ${row.user_id}`;
  return ok({ message: "Password changed. You can sign in now." });
});
