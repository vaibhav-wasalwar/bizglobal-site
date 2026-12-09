import ActionForm from "@/components/ActionForm";
import { saveLoyalty } from "../actions";
import { requireSql } from "@/lib/db";
import { bizId, requireBusiness } from "@/lib/biz";

type R = Record<string, string | number | null>;

export default async function Loyalty() {
  const id = await bizId();
  const sql = requireSql();
  const [{ biz }, cards] = await Promise.all([requireBusiness(), sql`SELECT name, phone, stamps, rewards FROM customers WHERE business_id = ${id} AND (stamps > 0 OR rewards > 0) ORDER BY stamps DESC LIMIT 100` as Promise<R[]>]);
  return (
    <>
      <div className="app-top"><div><h1>Loyalty card</h1><p className="muted" style={{ margin: 0 }}>A digital stamp card. Customers get a stamp every time you log a visit.</p></div></div>
      <div className="app-two">
        <div className="app-card">
          <h2>Card settings</h2>
          <ActionForm action={saveLoyalty} submit="Save loyalty card" resetOnSuccess={false}>
            <label>Stamps needed for a reward<input name="stamps_needed" type="number" min={2} max={30} defaultValue={biz.stamps_needed || 9} required /></label>
            <label>Reward<input name="reward_text" defaultValue={biz.reward_text} placeholder="Free coffee" required maxLength={120} /></label>
            <label>Reward value in ₹ (for your reports)<input name="reward_value" type="number" min={0} defaultValue={biz.reward_value || ""} placeholder="120" /></label>
          </ActionForm>
        </div>
        <div className="app-card" style={{ overflowX: "auto" }}>
          <h2>Active cards ({cards.length})</h2>
          {biz.stamps_needed === 0 ? <p className="muted">Save your card settings to start stamping.</p> : (
            <table>
              <thead><tr><th>Customer</th><th>Stamps</th><th>Rewards used</th></tr></thead>
              <tbody>{cards.map((c) => (
                <tr key={String(c.phone)}>
                  <td><b>{c.name || "—"}</b><br /><span className="muted" style={{ fontSize: 13 }}>+{String(c.phone)}</span></td>
                  <td><div className="stamps">{Array.from({ length: biz.stamps_needed }, (_, i) => <i key={i} className={i < Number(c.stamps) ? "on" : ""} />)}</div>
                    {Number(c.stamps) >= biz.stamps_needed && <span className="badge g" style={{ marginTop: 6 }}>Reward ready</span>}</td>
                  <td>{String(c.rewards)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
