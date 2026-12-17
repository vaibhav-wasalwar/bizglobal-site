import { cookies } from "next/headers";
import { requireSql } from "@/lib/db";
import { ADMIN_MAX_AGE, checkCredentials, COOKIE as ADMIN_COOKIE, createSession } from "@/lib/auth";
import { cookieOpts } from "@/lib/session";
import { fail, handler, ok, s, slow } from "@/lib/api";
import { verifyPassword } from "@/lib/password";
import { endUserSession, normalizeEmail, startUserSession, type Kind } from "@/lib/users";
import { audit } from "@/lib/team";
import { logActivity } from "@/lib/activity";

const MAX_TRIES = 5;
const LOCK_MIN = 15;

// Email + password sign-in for business and team accounts.
// 5 wrong passwords in a row lock the login for 15 minutes.
export const POST = handler(async (body) => {
  const kind = s(body.kind) as Kind;
  if (kind !== "business" && kind !== "team") return fail("Unknown account type.");
  const email = normalizeEmail(s(body.email));
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return fail("Please enter your email and password.");
  // The super admin (ADMIN_USERNAME / ADMIN_PASSWORD) can use the team tab too, not only /admin/login.
  if (kind === "team" && checkCredentials(s(body.email), password)) {
    await endUserSession(); // a team login left in this browser would win over the super admin
    (await cookies()).set(ADMIN_COOKIE, (await createSession()).value, cookieOpts(ADMIN_MAX_AGE));
    await audit({ id: null, name: "Super admin", role: "admin" }, "security", "Signed in", "Super admin", "Team login page");
    return ok({ redirect: "/team" });
  }
  const sql = requireSql();
  const [user] = await sql`SELECT id, kind, name, role, business_id, password_hash, active, failed_logins,
                                  CEIL(EXTRACT(EPOCH FROM (locked_until - now())) / 60)::int AS locked_min
                           FROM users WHERE kind = ${kind} AND lower(email) = ${email}`;
  if (user && user.locked_min > 0) {
    await slow();
    return fail(`Too many wrong passwords. This login is locked for ${user.locked_min} more minute${user.locked_min === 1 ? "" : "s"}.`, 429);
  }
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    if (user) {
      const tries = Number(user.failed_logins || 0) + 1;
      if (tries >= MAX_TRIES) {
        await sql`UPDATE users SET failed_logins = 0, locked_until = now() + make_interval(mins => ${LOCK_MIN}) WHERE id = ${user.id}`;
        if (kind === "team") await audit(null, "security", "Login blocked", email, `${MAX_TRIES} wrong passwords · locked ${LOCK_MIN} min`);
        await slow();
        return fail(`Too many wrong passwords. This login is locked for ${LOCK_MIN} minutes.`, 429);
      }
      await sql`UPDATE users SET failed_logins = ${tries} WHERE id = ${user.id}`;
    }
    await slow();
    return fail("Wrong email or password.", 401);
  }
  if (!user.active) return fail("This account has been switched off. Please contact support.", 403);
  await startUserSession({ id: user.id, kind });
  if (kind === "team") await audit({ id: Number(user.id), name: user.name || email, role: user.role }, "security", "Signed in", email, "Email and password");
  else logActivity({ id: Number(user.id), name: user.name, email, role: user.role, business_id: user.business_id }, "login", "Signed in");
  return ok({ redirect: kind === "team" ? "/team" : "/account" });
});
