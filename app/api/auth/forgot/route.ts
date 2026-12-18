import { publicUrl } from "@/lib/site";
import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { randomToken, sha256 } from "@/lib/password";
import { exposeDevSecrets, sendResetLink } from "@/lib/whatsapp";
import { normalizeEmail, type Kind } from "@/lib/users";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

export const POST = handler(async (body, req) => {
  const kind = s(body.kind) as Kind;
  if (kind !== "business" && kind !== "team") return fail("Unknown account type.");
  const email = normalizeEmail(s(body.email));
  if (!email) return fail("Please enter your email.");
  if (!allow(`forgot:${ipOf(req.headers)}`, 10, 60) || !allow(`forgot:${kind}:${email}`, 5, 60)) return fail(TOO_MANY, 429);
  const sql = requireSql();
  const [user] = await sql`SELECT id FROM users WHERE kind = ${kind} AND lower(email) = ${email} AND active`;
  let devLink: string | undefined;
  if (user) {
    const token = randomToken();
    await sql`INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (${sha256(token)}, ${user.id}, now() + interval '1 hour')`;
    const link = publicUrl(`/reset?token=${token}`, req).toString();
    await sendResetLink(email, link);
    if (exposeDevSecrets()) devLink = link;
  }
  // Same answer whether or not the email exists.
  return ok({ message: "If that email has an account, we've sent a reset link. It works for 1 hour.", ...(devLink ? { devLink } : {}) });
});
