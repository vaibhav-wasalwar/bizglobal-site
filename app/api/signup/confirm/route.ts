import { requireSql } from "@/lib/db";
import { fail, handler, ok } from "@/lib/api";
import { currentUser } from "@/lib/users";
import { TRIAL_DAYS, findPlan, monthlyValue, planLine, readDetails } from "@/lib/signup";

// Step 3 of the plan signup pop-up ("Start my free trial"), for a business that is signed in.
// New sign-ups already have their trial from step 2. Someone who used "Sign in instead" gets the
// plan on their trial if they are still on one; a paying business gets a plan-change request for the team.
export const POST = handler(async (body) => {
  const me = await currentUser();
  if (!me || me.kind !== "business" || !me.business_id) return fail("Please sign in first.", 401);
  if (me.role !== "owner") return fail("Only the owner can choose or change the plan.", 403);
  const { d } = readDetails(body, false);
  const plan = d ? await findPlan(d.plan) : null;
  const sql = requireSql();
  const [b] = await sql`SELECT id, name, phone, city, status, plan_id, lead_id, trial_ends_on::text AS trial_ends_on FROM businesses WHERE id = ${me.business_id}`;
  if (!b) return fail("Business not found.", 404);

  if (!d || !plan || b.plan_id === plan.id) return ok({ trialEndsOn: b.trial_ends_on, status: b.status });

  if (b.status === "trial") {
    const [u] = await sql`
      UPDATE businesses SET plan_id = ${plan.id},
        trial_ends_on = coalesce(trial_ends_on, (now() AT TIME ZONE 'Asia/Kolkata')::date + ${TRIAL_DAYS}::int)
      WHERE id = ${b.id} RETURNING trial_ends_on::text AS trial_ends_on`;
    return ok({ trialEndsOn: u.trial_ends_on, status: "trial" });
  }

  // Already active (or paused): the team handles a plan switch (the owner can also pay online under Plan & billing).
  const [lead] = await sql`
    INSERT INTO leads (name, phone, business, city, email, message, source, stage, plan_id, value, business_id, next_follow_up)
    VALUES (${me.name}, ${b.phone || me.phone || ""}, ${b.name}, ${b.city}, ${me.email ?? ""}, ${`Wants to switch plan: ${planLine(plan, d)}`},
            'signup', 'new', ${plan.id}, ${monthlyValue(plan, d.cycle)}, ${b.id}, now())
    RETURNING id`;
  await sql`INSERT INTO lead_activities (lead_id, actor_name, kind, body) VALUES (${lead.id}, 'Website', 'system', 'Asked to change plan from the plans pop-up')`;
  return ok({ trialEndsOn: null, status: b.status, requested: true });
});
