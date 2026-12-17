import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { addCustomer } from "../actions";
import { requireSql } from "@/lib/db";
import { program } from "@/lib/loyalty";
import { fmtDate, inr, bizId, requireModule } from "@/lib/biz";

type R = Record<string, string | number | Date | null>;

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [id, { q = "" }] = await Promise.all([bizId(), searchParams]);
  const like = `%${q.replace(/[%_]/g, "")}%`;
  const sql = requireSql();
  const [{ biz }, rows] = await Promise.all([requireModule("customers"), sql`
    SELECT c.id, c.name, c.phone, c.stamps, c.points, c.rewards, c.birthday,
           count(v.id)::int AS visits, coalesce(sum(v.amount - v.discount), 0)::int AS spend, max(v.created_at) AS last_visit
    FROM customers c LEFT JOIN visits v ON v.customer_id = c.id
    WHERE c.business_id = ${id} AND (${q} = '' OR c.name ILIKE ${like} OR c.phone LIKE ${like})
    GROUP BY c.id ORDER BY max(v.created_at) DESC NULLS LAST, c.created_at DESC LIMIT 300` as Promise<R[]>]);
  const p = program(biz);
  return (
    <>
      <div className="app-top">
        <div><h1>Customers</h1><p className="muted" style={{ margin: 0 }}>{rows.length} shown. Everyone you log a visit for is added here.</p></div>
        <form className="btn-row"><input name="q" defaultValue={q} placeholder="Search name or number" style={{ width: 240 }} /><button className="app-btn">Search</button></form>
      </div>
      <div className="app-two">
        <div className="app-card">
          <h2>Add a customer</h2>
          <ActionForm action={addCustomer} submit="Save customer">
            <label>Mobile<input name="phone" type="tel" required placeholder="98xxxxxxxx" /></label>
            <label>Name<input name="name" maxLength={120} /></label>
            <label>Birthday (optional)<input name="birthday" type="date" /></label>
          </ActionForm>
        </div>
        <div className="app-card" style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>Customer</th><th>Visits</th><th>Spend</th><th>Loyalty</th><th>Last visit</th><th></th></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={String(c.id)}>
                <td><b>{String(c.name || "—")}</b><br /><span className="muted" style={{ fontSize: 13 }}>+{String(c.phone)}</span></td>
                <td>{String(c.visits)}</td><td>{inr(c.spend as number)}</td>
                <td>{!p.on ? "—" : p.mode === "points" ? `${c.points} pts` : `${c.stamps}/${p.needed} stamps`}</td>
                <td>{c.last_visit ? fmtDate(c.last_visit) : "—"}</td>
                <td><Link className="app-btn sm" href={`/app/visit?phone=${c.phone}`}>Log visit</Link></td>
              </tr>
            ))}</tbody>
          </table>
          {rows.length === 0 && <p className="muted">No customers yet. Log your first visit to start your list.</p>}
        </div>
      </div>
    </>
  );
}
