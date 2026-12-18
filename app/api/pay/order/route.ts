import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { currentUser } from "@/lib/users";
import { findPlan } from "@/lib/signup";
import { planPrice } from "@/lib/subscriptions";
import { createOrder, razorpayKeyId, razorpayReady } from "@/lib/razorpay";
import { allow, TOO_MANY } from "@/lib/limit";

// Starts an online payment for a plan: makes a Razorpay order for the plan's price (always read from Neon,
// never from the browser) and returns what Razorpay Checkout needs. Works when the trial is over too.
export const POST = handler(async (body) => {
  if (!razorpayReady()) return fail("Online payment is not switched on yet. Please message us on WhatsApp.", 503);
  const me = await currentUser();
  if (!me || me.kind !== "business" || !me.business_id) return fail("Please sign in first.", 401);
  if (me.role !== "owner") return fail("Only the owner can pay for the plan.", 403);
  if (!allow(`pay:${me.id}`, 20, 60)) return fail(TOO_MANY, 429);

  const cycle = body.cycle === "yearly" ? "yearly" : "monthly";
  const plan = await findPlan(s(body.plan, 40));
  if (!plan) return fail("Choose a plan.");
  const amount = planPrice(plan, cycle);
  if (!(amount > 0)) return fail("This plan has no price yet.");

  const sql = requireSql();
  const [b] = await sql`SELECT id, name, phone, status FROM businesses WHERE id = ${me.business_id}`;
  if (!b) return fail("Business not found.", 404);
  if (b.status === "cancelled") return fail("This account is closed. Please message us on WhatsApp to open it again.", 403);

  const order = await createOrder(amount, `bg-${b.id}-${Date.now()}`, {
    business_id: String(b.id), business: String(b.name).slice(0, 200), plan: plan.name, cycle,
  });
  await sql`INSERT INTO razorpay_orders (order_id, business_id, plan_id, cycle, list_price, amount, user_id, user_name)
            VALUES (${order.id}, ${b.id}, ${plan.id}, ${cycle}, ${amount}, ${amount}, ${me.id}, ${me.name})`;
  return ok({
    key: razorpayKeyId(), orderId: order.id, amount: order.amount, currency: order.currency,
    description: `${plan.name} plan · ${cycle}`, business: b.name,
    prefill: { name: me.name, email: me.email ?? "", contact: String(b.phone || me.phone || "") },
  });
});
