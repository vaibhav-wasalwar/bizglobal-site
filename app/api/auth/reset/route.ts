import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { hashPassword, sha256 } from "@/lib/password";
import { passwordProblem } from "@/lib/users";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

export const POST = handler(async (body, req) => {
  if (!allow(`reset:${ipOf(req.headers)}`, 20, 15)) return fail(TOO_MANY, 429);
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
  // A new password signs out every phone and computer that was signed in, and ends any other reset links.
  await sql.transaction([
    sql`UPDATE users SET password_hash = ${await hashPassword(password)}, session_version = session_version + 1, failed_logins = 0, locked_until = NULL WHERE id = ${row.user_id}`,
    sql`UPDATE password_resets SET used_at = now() WHERE user_id = ${row.user_id} AND used_at IS NULL`,
  ]);
  return ok({ message: "Password changed. You can sign in now." });
});
