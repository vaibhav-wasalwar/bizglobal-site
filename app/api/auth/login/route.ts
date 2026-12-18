import { cookies } from "next/headers";
import { requireSql } from "@/lib/db";
import { ADMIN_MAX_AGE, adminLogin, COOKIE as ADMIN_COOKIE, createSession, isAdminName } from "@/lib/auth";
import { cookieOpts } from "@/lib/session";
import { fail, handler, ok, s, slow } from "@/lib/api";
import { verifyPassword } from "@/lib/password";
import { endUserSession, normalizeEmail, startUserSession, type Kind } from "@/lib/users";
import { audit } from "@/lib/team";
import { logActivity } from "@/lib/activity";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

const MAX_TRIES = 5;
const LOCK_MIN = 15;

// Email + password sign-in for business and team accounts.
// 5 wrong passwords in a row lock the login for 15 minutes.
export const POST = handler(async (body, req) => {
  const kind = s(body.kind) as Kind;
  if (kind !== "business" && kind !== "team") return fail("Unknown account type.");
  const email = normalizeEmail(s(body.email));
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return fail("Please enter your email and password.");
  // The super admin (ADMIN_USERNAME / ADMIN_PASSWORD) can use the team tab too, not only /admin/login.
  const ip = ipOf(req.headers);
  if (kind === "team" && isAdminName(s(body.email))) {
    const r = adminLogin(s(body.email), password, ip);
    if (r !== "ok") { await slow(); return r === "wait" ? fail("Too many tries. Please wait 15 minutes.", 429) : fail("Wrong email or password.", 401); }
    await endUserSession(); // a team login left in this browser would win over the super admin
    (await cookies()).set(ADMIN_COOKIE, (await createSession()).value, cookieOpts(ADMIN_MAX_AGE));
    await audit({ id: null, name: "Super admin", role: "admin" }, "security", "Signed in", "Super admin", "Team login page");
    return ok({ redirect: "/team" });
  }
  if (!allow(`login:${ip}`, 30, 15)) return fail(TOO_MANY, 429); // one address trying many accounts
  const sql = requireSql();
  // Every try is counted before the password is checked, so many tries at once can't get past the limit. Signing in clears the count.
  const [user] = await sql`
    UPDATE users SET failed_logins = CASE WHEN failed_logins + 1 >= ${MAX_TRIES}::int THEN 0 ELSE failed_logins + 1 END,
      locked_until = CASE WHEN failed_logins + 1 >= ${MAX_TRIES}::int THEN now() + make_interval(mins => ${LOCK_MIN}) END
    WHERE kind = ${kind} AND lower(email) = ${email} AND (locked_until IS NULL OR locked_until <= now())
    RETURNING id, kind, name, role, business_id, password_hash, active, locked_until IS NOT NULL AS last_try`;
  if (!user) {
    const [l] = await sql`SELECT greatest(1, ceil(extract(epoch FROM locked_until - now()) / 60))::int AS min FROM users
                          WHERE kind = ${kind} AND lower(email) = ${email} AND locked_until > now()`;
    await slow();
    return l ? fail(`Too many wrong passwords. This login is locked for ${l.min} more minute${l.min === 1 ? "" : "s"}.`, 429) : fail("Wrong email or password.", 401);
  }
  if (!(await verifyPassword(password, user.password_hash))) {
    await slow();
    if (user.last_try) {
      if (kind === "team") await audit(null, "security", "Login blocked", email, `${MAX_TRIES} wrong passwords · locked ${LOCK_MIN} min`);
      return fail(`Too many wrong passwords. This login is locked for ${LOCK_MIN} minutes.`, 429);
    }
    return fail("Wrong email or password.", 401);
  }
  if (!user.active) return fail("This account has been switched off. Please contact support.", 403);
  await startUserSession({ id: user.id, kind });
  if (kind === "team") await audit({ id: Number(user.id), name: user.name || email, role: user.role }, "security", "Signed in", email, "Email and password");
  else logActivity({ id: Number(user.id), name: user.name, email, role: user.role, business_id: user.business_id }, "login", "Signed in");
  return ok({ redirect: kind === "team" ? "/team" : "/account" });
});
