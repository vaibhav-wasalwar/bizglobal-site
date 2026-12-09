import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { checkOtp } from "@/lib/otp";
import { KINDS, normalizePhone, startUserSession, type Kind } from "@/lib/users";

export const POST = handler(async (body) => {
  const kind = s(body.kind) as Kind;
  if (!KINDS.includes(kind)) return fail("Unknown account type.");
  const phone = normalizePhone(s(body.phone, 30));
  const code = s(body.code, 10);
  if (!phone || !/^\d{6}$/.test(code)) return fail("Please enter the 6-digit code.");

  const res = await checkOtp(phone, kind, code);
  if (!res.ok) return fail(res.error!, 401);

  const sql = requireSql();
  let [user] = await sql`SELECT id, active FROM users WHERE kind = ${kind} AND phone = ${phone} ORDER BY id LIMIT 1`;
  if (!user && kind === "customer") {
    [user] = await sql`INSERT INTO users (kind, role, phone) VALUES ('customer', 'customer', ${phone})
                       ON CONFLICT DO NOTHING RETURNING id, active`;
    if (!user) [user] = await sql`SELECT id, active FROM users WHERE kind = 'customer' AND phone = ${phone}`;
  }
  if (!user) return fail("No account uses this number.", 404);
  if (!user.active) return fail("This account has been switched off. Please contact support.", 403);
  await startUserSession({ id: user.id, kind });
  return ok({ redirect: kind === "customer" ? "/me" : kind === "business" ? "/app" : "/account" });
});
