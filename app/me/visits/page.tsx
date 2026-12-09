import { requireSql } from "@/lib/db";
import { requireCustomer } from "@/lib/me";
import { inr, fmtDate } from "@/lib/biz";
import Empty from "../Empty";

type Visit = { id: number; business: string; amount: number; stamps_added: number; reward_redeemed: boolean; discount: number; created_at: Date };

export default async function Visits() {
  const me = await requireCustomer();
  const sql = requireSql();
  const rows = (await sql`
    SELECT v.id, b.name AS business, v.amount, v.stamps_added, v.reward_redeemed, v.discount, v.created_at
    FROM visits v JOIN customers c ON c.id = v.customer_id JOIN businesses b ON b.id = v.business_id
    WHERE c.phone = ${me.phone}
    ORDER BY v.created_at DESC LIMIT 200`) as Visit[];
  const total = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
  const saved = rows.reduce((s, r) => s + Number(r.discount || 0), 0);
  return (
    <>
      <h1>My visits</h1>
      {rows.length === 0 ? (
        <Empty icon="📈" title="No visits yet.">Every visit a shop logs with your phone number shows up here.</Empty>
      ) : (
        <>
          <p className="muted" style={{ marginTop: 0 }}>{rows.length} visit{rows.length === 1 ? "" : "s"} · {inr(total)} spent{saved > 0 && ` · ${inr(saved)} saved`}</p>
          <div className="app-card" style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>When</th><th>Shop</th><th>Bill</th><th>Stamps</th><th></th></tr></thead>
              <tbody>{rows.map((v) => (
                <tr key={v.id}>
                  <td>{fmtDate(v.created_at)}</td><td><b>{v.business}</b></td><td>{inr(v.amount)}</td>
                  <td>{v.stamps_added > 0 ? `+${v.stamps_added}` : "—"}</td>
                  <td>{v.reward_redeemed && <span className="badge g">Reward used</span>} {v.discount > 0 && <span className="badge">{inr(v.discount)} off</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
