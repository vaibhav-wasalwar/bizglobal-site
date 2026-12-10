import { requireSql } from "@/lib/db";
import { requireCustomer } from "@/lib/me";
import { inr } from "@/lib/biz";
import Empty from "../Empty";

type Offer = { id: number; business: string; code: string; description: string; kind: string; value: number; expires_on: Date | null };

export default async function Offers() {
  const me = await requireCustomer();
  const sql = requireSql();
  const offers = (await sql`
    SELECT o.id, b.name AS business, o.code, o.description, o.kind, o.value, o.expires_on
    FROM coupons o JOIN businesses b ON b.id = o.business_id
    JOIN customers c ON c.business_id = o.business_id AND c.phone = ${me.phone}
    WHERE o.active AND o.show_in_app AND (o.expires_on IS NULL OR o.expires_on >= (now() AT TIME ZONE 'Asia/Kolkata')::date)
      AND (o.max_uses = 0 OR o.uses < o.max_uses)
      AND CASE o.for_whom
        WHEN 'first_visit' THEN NOT EXISTS (SELECT 1 FROM visits v WHERE v.customer_id = c.id)
        WHEN 'regulars' THEN (SELECT count(*) FROM visits v WHERE v.customer_id = c.id) >= 5
        WHEN 'birthday' THEN extract(month FROM c.birthday) = extract(month FROM now() AT TIME ZONE 'Asia/Kolkata')
        ELSE true END
      AND NOT (o.once_per_customer AND EXISTS (SELECT 1 FROM visits v WHERE v.customer_id = c.id AND v.coupon_code = o.code))
    ORDER BY o.expires_on NULLS LAST, o.created_at DESC`) as Offer[];
  return (
    <>
      <h1>Offers</h1>
      {offers.length === 0 ? (
        <Empty icon="🏷" title="No offers right now.">Offers from the shops you visit show up here. Show the code at the counter to use one.</Empty>
      ) : (
        <div className="me-cards">
          {offers.map((o) => (
            <div key={o.id} className="app-card me-card">
              <div className="me-top"><b>{o.business}</b><span className="badge">{o.kind === "percent" ? `${o.value}% off` : `${inr(o.value)} off`}</span></div>
              {o.description && <p style={{ margin: 0 }}>{o.description}</p>}
              <div className="me-code">{o.code}</div>
              <div className="foot muted">{o.expires_on ? `Valid till ${o.expires_on.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : "No expiry"}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
