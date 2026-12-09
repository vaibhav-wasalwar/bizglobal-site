import ActionForm from "@/components/ActionForm";
import { createCoupon, toggleCoupon } from "../actions";
import { requireSql } from "@/lib/db";
import { bizId, requireBusiness } from "@/lib/biz";

type R = Record<string, string | number | boolean | Date | null>;

export default async function Offers() {
  const id = await bizId();
  const sql = requireSql();
  const [, rows] = await Promise.all([requireBusiness(), sql`SELECT * FROM coupons WHERE business_id = ${id} ORDER BY active DESC, created_at DESC` as Promise<R[]>]);
  return (
    <>
      <div className="app-top"><div><h1>Offers &amp; coupons</h1><p className="muted" style={{ margin: 0 }}>Create codes for festivals, birthdays or slow days. Apply them when you log a visit or make a bill.</p></div></div>
      <div className="app-two">
        <div className="app-card">
          <h2>New coupon</h2>
          <ActionForm action={createCoupon} submit="Create coupon">
            <label>Code<input name="code" required placeholder="DIWALI20" style={{ textTransform: "uppercase" }} maxLength={30} /></label>
            <label>Description<input name="description" placeholder="20% off for Diwali" maxLength={160} /></label>
            <div className="row">
              <label>Type<select name="kind" defaultValue="percent"><option value="percent">% off</option><option value="flat">₹ off</option></select></label>
              <label>Value<input name="value" type="number" min={1} required /></label>
            </div>
            <div className="row">
              <label>Minimum bill ₹ (optional)<input name="min_bill" type="number" min={0} /></label>
              <label>Max discount ₹ (for % off)<input name="max_discount" type="number" min={0} /></label>
            </div>
            <div className="row">
              <label>Valid until (optional)<input name="expires_on" type="date" /></label>
              <label>Max uses (optional)<input name="max_uses" type="number" min={0} /></label>
            </div>
          </ActionForm>
        </div>
        <div className="app-card" style={{ overflowX: "auto" }}>
          <h2>Your coupons ({rows.length})</h2>
          <table>
            <thead><tr><th>Code</th><th>Discount</th><th>Valid until</th><th>Used</th><th></th></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={String(c.id)} style={c.active ? undefined : { opacity: 0.5 }}>
                <td><b>{String(c.code)}</b><br /><span className="muted" style={{ fontSize: 13 }}>{String(c.description || "")}</span></td>
                <td>{c.kind === "percent" ? `${c.value}%` : `₹${c.value}`}{Number(c.max_discount) > 0 ? ` up to ₹${c.max_discount}` : ""}{Number(c.min_bill) > 0 ? <><br /><span className="muted" style={{ fontSize: 13 }}>on ₹{String(c.min_bill)}+</span></> : null}</td>
                <td>{c.expires_on instanceof Date ? c.expires_on.toLocaleDateString("en-IN") : "No end"}</td>
                <td>{String(c.uses)}{Number(c.max_uses) > 0 ? ` / ${c.max_uses}` : ""}</td>
                <td><form action={toggleCoupon}><input type="hidden" name="id" value={String(c.id)} /><button className="app-btn sm">{c.active ? "Pause" : "Turn on"}</button></form></td>
              </tr>
            ))}</tbody>
          </table>
          {rows.length === 0 && <p className="muted">No coupons yet.</p>}
        </div>
      </div>
    </>
  );
}
