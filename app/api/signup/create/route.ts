import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { hashPassword } from "@/lib/password";
import { emailOk, normalizeEmail, passwordProblem, startUserSession } from "@/lib/users";
import { TRIAL_DAYS, findPlan, monthlyValue, planLine, readDetails } from "@/lib/signup";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

// Step 2 of the plan signup pop-up: creates the business (on a free trial of the chosen plan),
// the owner's login, and a lead so the BizGlobal team can follow up before the trial ends.
export const POST = handler(async (body, req) => {
  if (s(body.website)) return fail("Please try again.");
  const { d, error } = readDetails(body, false);
  if (!d) return fail(error!);
  const email = normalizeEmail(s(body.loginEmail, 200)) || d.email;
  const password = typeof body.password === "string" ? body.password : "";
  if (!emailOk(email)) return fail("Please enter a valid email.");
  const pwErr = passwordProblem(password);
  if (pwErr) return fail(pwErr);
  if (!allow(`signup:${ipOf(req.headers)}`, 10, 60)) return fail(TOO_MANY, 429);

  const sql = requireSql();
  const [exists] = await sql`SELECT 1 FROM users WHERE kind = 'business' AND lower(email) = ${email}`;
  if (exists) return fail("An account with this email already exists. Use \"Sign in instead\".", 409);

  const plan = await findPlan(d.plan);
  const line = planLine(plan, d);
  const hash = await hashPassword(password);
  const [biz] = await sql`
    INSERT INTO businesses (name, city, phone, category, status, plan_id, trial_ends_on, team_notes)
    VALUES (${d.businessName}, ${d.city}, ${d.phone}, ${d.type}, 'trial', ${plan?.id ?? null},
            ((now() AT TIME ZONE 'Asia/Kolkata')::date + ${TRIAL_DAYS}::int),
            ${`Signed up online: ${line}`})
    RETURNING id, trial_ends_on::text AS trial_ends_on`;
  const [user] = await sql`
    INSERT INTO users (kind, role, name, email, phone, password_hash, business_id)
    VALUES ('business', 'owner', ${d.name}, ${email}, ${d.phone}, ${hash}, ${biz.id}) RETURNING id`;
  const [lead] = await sql`
    INSERT INTO leads (name, phone, business, city, email, message, source, stage, plan_id, value, business_id, next_follow_up)
    VALUES (${d.name}, ${d.phone}, ${d.businessName}, ${d.city}, ${email}, ${`Started ${TRIAL_DAYS}-day free trial: ${line}`},
            'signup', 'proposal', ${plan?.id ?? null}, ${monthlyValue(plan, d.cycle)}, ${biz.id},
            (${biz.trial_ends_on}::date - 1)::timestamp AT TIME ZONE 'Asia/Kolkata' + interval '11 hours')
    RETURNING id`;
  await sql`UPDATE businesses SET lead_id = ${lead.id} WHERE id = ${biz.id}`;
  await sql`INSERT INTO lead_activities (lead_id, actor_name, kind, body) VALUES (${lead.id}, 'Website', 'system', ${`Signed up online and started the free trial (ends ${biz.trial_ends_on})`})`;
  await startUserSession({ id: user.id, kind: "business" });
  return ok({ trialEndsOn: biz.trial_ends_on, businessName: d.businessName });
});
