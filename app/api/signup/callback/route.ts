import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { findPlan, monthlyValue, planLine, readDetails } from "@/lib/signup";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

// "Call me instead" in the plan signup pop-up: saves a lead for the BizGlobal team to call back.
export const POST = handler(async (body, req) => {
  if (s(body.website)) return ok(); // honeypot
  const { d, error } = readDetails(body, false);
  if (!d) return fail(error!);
  if (!allow(`lead:${ipOf(req.headers)}`, 15, 60)) return fail(TOO_MANY, 429);
  const plan = await findPlan(d.plan);
  const sql = requireSql();
  // Same phone asked in the last hour: update that lead instead of making a duplicate.
  const [recent] = await sql`SELECT id FROM leads WHERE phone = ${d.phone} AND source = 'website' AND created_at > now() - interval '1 hour' ORDER BY id DESC LIMIT 1`;
  const message = `Call me about the ${planLine(plan, d)}`;
  if (recent) {
    await sql`UPDATE leads SET name = ${d.name}, business = ${d.businessName}, city = ${d.city}, email = ${d.email},
              plan_id = ${plan?.id ?? null}, value = ${monthlyValue(plan, d.cycle)}, message = ${message}, updated_at = now()
              WHERE id = ${recent.id}`;
    return ok();
  }
  const [lead] = await sql`
    INSERT INTO leads (name, phone, business, city, email, message, source, stage, plan_id, value, next_follow_up)
    VALUES (${d.name}, ${d.phone}, ${d.businessName}, ${d.city}, ${d.email}, ${message}, 'website', 'new',
            ${plan?.id ?? null}, ${monthlyValue(plan, d.cycle)}, now())
    RETURNING id`;
  await sql`INSERT INTO lead_activities (lead_id, actor_name, kind, body) VALUES (${lead.id}, 'Website', 'system', ${`Asked for a call back from the plans pop-up: ${planLine(plan, d)}`})`;
  return ok();
});
