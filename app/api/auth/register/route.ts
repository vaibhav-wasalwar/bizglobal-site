import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { hashPassword } from "@/lib/password";
import { TRIAL_DAYS } from "@/lib/signup";
import { emailOk, normalizeEmail, normalizePhone, passwordProblem, startUserSession } from "@/lib/users";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

// Register a new business and its owner account, on the same free trial as the plans pop-up.
export const POST = handler(async (body, req) => {
  const businessName = s(body.businessName, 160);
  const name = s(body.name, 120);
  const city = s(body.city, 80);
  const email = normalizeEmail(s(body.email));
  const phone = normalizePhone(s(body.phone, 30));
  const password = typeof body.password === "string" ? body.password : "";
  if (!businessName || !name) return fail("Please enter your business name and your name.");
  if (!emailOk(email)) return fail("Please enter a valid email.");
  if (!phone) return fail("Please enter a valid WhatsApp number.");
  const pwErr = passwordProblem(password);
  if (pwErr) return fail(pwErr);
  if (!allow(`signup:${ipOf(req.headers)}`, 10, 60)) return fail(TOO_MANY, 429);

  const sql = requireSql();
  const [exists] = await sql`SELECT 1 FROM users WHERE kind = 'business' AND lower(email) = ${email}`;
  if (exists) return fail("An account with this email already exists. Try signing in instead.", 409);

  const hash = await hashPassword(password);
  const [biz] = await sql`INSERT INTO businesses (name, city, phone, status, trial_ends_on)
    VALUES (${businessName}, ${city}, ${phone}, 'trial', (now() AT TIME ZONE 'Asia/Kolkata')::date + ${TRIAL_DAYS}::int) RETURNING id`;
  const [user] = await sql`
    INSERT INTO users (kind, role, name, email, phone, password_hash, business_id)
    VALUES ('business', 'owner', ${name}, ${email}, ${phone}, ${hash}, ${biz.id}) RETURNING id`;
  await startUserSession({ id: user.id, kind: "business" });
  return ok({ redirect: "/app" });
});
