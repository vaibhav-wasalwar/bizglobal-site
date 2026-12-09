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
    WHERE o.active AND (o.expires_on IS NULL OR o.expires_on >= (now() AT TIME ZONE 'Asia/Kolkata')::date)
      AND o.business_id IN (SELECT business_id FROM customers WHERE phone = ${me.phone})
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
