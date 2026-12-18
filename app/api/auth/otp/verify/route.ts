import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { checkOtp } from "@/lib/otp";
import { KINDS, normalizePhone, startUserSession, type Kind } from "@/lib/users";
import { audit } from "@/lib/team";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

export const POST = handler(async (body, req) => {
  const kind = s(body.kind) as Kind;
  if (!KINDS.includes(kind)) return fail("Unknown account type.");
  const phone = normalizePhone(s(body.phone, 30));
  const code = s(body.code, 10);
  if (!phone || !/^\d{6}$/.test(code)) return fail("Please enter the 6-digit code.");
  if (!allow(`verify:${ipOf(req.headers)}`, 30, 15)) return fail(TOO_MANY, 429);

  const res = await checkOtp(phone, kind, code);
  if (!res.ok) return fail(res.error!, 401);

  const sql = requireSql();
  let [user] = await sql`SELECT id, active, name, role, (locked_until > now()) AS locked FROM users WHERE kind = ${kind} AND phone = ${phone} ORDER BY id LIMIT 1`;
  if (!user && kind === "customer") {
    [user] = await sql`INSERT INTO users (kind, role, phone) VALUES ('customer', 'customer', ${phone})
                       ON CONFLICT DO NOTHING RETURNING id, active`;
    if (!user) [user] = await sql`SELECT id, active FROM users WHERE kind = 'customer' AND phone = ${phone}`;
  }
  if (!user) return fail("No account uses this number.", 404);
  if (!user.active) return fail("This account has been switched off. Please contact support.", 403);
  if (user.locked) return fail("This login is locked for a few minutes after too many wrong passwords.", 429);
  await startUserSession({ id: user.id, kind });
  if (kind === "team") await audit({ id: Number(user.id), name: user.name || `+${phone}`, role: user.role }, "security", "Signed in", `+${phone}`, "WhatsApp code");
  return ok({ redirect: kind === "customer" ? "/me" : kind === "business" ? "/app" : "/team" });
});
