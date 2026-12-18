import type { requireSql } from "./db";

type Sql = ReturnType<typeof requireSql>;

/**
 * The first two steps of every transaction that bills an order or uses a coupon, a reward or points.
 * Step 1 makes the bills of one business wait for each other. Step 2 checks everything again and stops the
 * whole transaction (nothing is saved) if a bill that came just before already used it.
 */
export const claim = (sql: Sql, o: { bizId: number; phone: string; couponId?: number | null; stamps?: number; points?: number; orderIds?: number[] }) => [
  sql`SELECT pg_advisory_xact_lock(hashtext('bill'), ${o.bizId}::int)`,
  // Turning the reason into a number fails on purpose: that is what cancels the transaction, and claimError() reads the reason back.
  sql`SELECT CASE WHEN bad IS NULL THEN 0 ELSE ('claim-' || bad)::int END AS ok FROM (SELECT CASE
      WHEN EXISTS (SELECT 1 FROM orders WHERE business_id = ${o.bizId} AND id = ANY(${o.orderIds ?? []}::bigint[]) AND status IN ('billed', 'cancelled')) THEN 'order'
      WHEN EXISTS (SELECT 1 FROM coupons co WHERE co.id = ${o.couponId ?? null}::bigint AND co.business_id = ${o.bizId} AND (NOT co.active OR (co.max_uses > 0 AND co.uses >= co.max_uses)
        OR ((co.once_per_customer OR co.for_whom = 'first_visit') AND EXISTS (SELECT 1 FROM visits v JOIN customers c ON c.id = v.customer_id
             WHERE c.business_id = co.business_id AND c.phone = ${o.phone} AND (co.for_whom = 'first_visit' OR v.coupon_code = co.code))))) THEN 'coupon'
      WHEN ${o.stamps ?? 0}::int > 0 AND coalesce((SELECT stamps FROM customers WHERE business_id = ${o.bizId} AND phone = ${o.phone}), 0) < ${o.stamps ?? 0}::int THEN 'reward'
      WHEN ${o.points ?? 0}::int > 0 AND coalesce((SELECT points FROM customers WHERE business_id = ${o.bizId} AND phone = ${o.phone}), 0) < ${o.points ?? 0}::int THEN 'points'
    END AS bad) x`,
];

/** The message for staff when claim() stopped a transaction, or "" for any other error. */
export function claimError(e: unknown) {
  const why = /claim-(order|coupon|reward|points)/.exec((e as Error)?.message || "")?.[1];
  return why === "order" ? "This order was already billed or cancelled. Check the table and try again."
    : why === "coupon" ? "This coupon was just used up or switched off."
    : why === "reward" ? "This customer's reward was just used."
    : why === "points" ? "This customer's points were just used." : "";
}
