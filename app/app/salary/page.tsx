import ActionForm from "@/components/ActionForm";
import { bizId, requireBusiness, monthIST, inr } from "@/lib/biz";
import { payroll } from "@/lib/payroll";
import { canSeePrivate } from "@/lib/staff";
import { addAdvance, deleteAdvance, paySalary, undoPay } from "./actions";

export const metadata = { title: "Salary" };

export default async function Salary({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  const month = /^\d{4}-\d{2}$/.test(sp.month || "") ? sp.month! : monthIST();
  const { me } = await requireBusiness();
  if (!(await canSeePrivate(me))) return (
    <><div className="app-top"><h1>Salary</h1></div>
      <div className="app-card"><p className="muted" style={{ margin: 0 }}>Only the owner, or people they allow, can see salaries. The owner can allow you under Team &amp; invites.</p></div></>
  );
  const { rows, advances, dim } = await payroll(id, month);
  const paid = rows.reduce((s, r) => s + (r.paid?.amount || 0), 0);
  const toPay = rows.filter((r) => !r.paid).reduce((s, r) => s + r.to_pay, 0);
  const adv = rows.reduce((s, r) => s + r.advance, 0);
  return (
    <>
      <div className="app-top">
        <div><h1>Salary</h1><p className="muted" style={{ margin: 0 }}>Worked out from attendance: paid days = present + leave + half days × ½, out of {dim} days.</p></div>
        <form style={{ display: "flex", gap: 8 }}>
          <input type="month" name="month" defaultValue={month} style={{ width: "auto" }} /><button className="app-btn sm">Go</button>
          <a className="app-btn sm" href={`/api/biz/salary?month=${month}`}>Export CSV</a>
        </form>
      </div>
      <div className="stat-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        <div className="app-card stat"><div className="k">Paid · {month}</div><div className="v">{inr(paid)}</div></div>
        <div className="app-card stat"><div className="k">Still to pay</div><div className="v">{inr(toPay)}</div></div>
        <div className="app-card stat"><div className="k">Advances given</div><div className="v">{inr(adv)}</div></div>
      </div>
      <div className="app-card" style={{ overflowX: "auto", marginBottom: 18 }}>
        {rows.length === 0 ? <p className="muted" style={{ margin: 0 }}>Add staff with a monthly salary under Staff &amp; attendance first.</p> : (
          <table>
            <thead><tr><th>Staff</th><th>Monthly</th><th>P / ½ / L / A</th><th>Paid days</th><th>Earned</th><th>Advance</th><th>To pay</th><th></th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td><b>{r.name}</b>{r.role && <><br /><span className="muted" style={{ fontSize: 13 }}>{r.role}</span></>}</td>
                <td>{inr(r.monthly)}</td>
                <td>{r.present} / {r.half} / {r.leave} / {r.absent}</td>
                <td>{r.paid_days}</td><td>{inr(r.earned)}</td><td>{r.advance ? inr(r.advance) : "—"}</td><td><b>{inr(r.to_pay)}</b></td>
                <td style={{ minWidth: 220 }}>
                  {r.paid ? (
                    <form action={undoPay} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span className="badge g">Paid {inr(r.paid.amount)} on {r.paid.paid_on}</span>
                      <input type="hidden" name="id" value={r.paid.id} /><button className="linkbtn" title="Undo payment">undo</button>
                    </form>
                  ) : (
                    <details className="pay">
                      <summary className="app-btn sm pri">Pay</summary>
                      <form action={paySalary} className="form" style={{ gap: 8, marginTop: 8 }}>
                        <input type="hidden" name="staff_id" value={r.id} /><input type="hidden" name="month" value={month} />
                        <label>Bonus / incentive ₹<input name="bonus" type="number" min={0} /></label>
                        <label>Other deductions ₹<input name="deductions" type="number" min={0} /></label>
                        <label>Paid by<select name="mode"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank</option><option value="card">Card</option></select></label>
                        <button className="app-btn pri sm">Mark paid</button>
                      </form>
                    </details>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <div className="app-two">
        <div className="app-card">
          <h2>Give an advance</h2>
          <ActionForm action={addAdvance} submit="Save advance">
            <input type="hidden" name="month" value={month} />
            <label>Staff<select name="staff_id" required>{rows.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
            <label>Amount ₹<input name="amount" type="number" min={1} required /></label>
            <label>Note<input name="note" maxLength={200} /></label>
          </ActionForm>
        </div>
        <div className="app-card">
          <h2>Advances · {month}</h2>
          {advances.length === 0 ? <p className="muted">No advances this month.</p> : (
            <table><tbody>{advances.map((a) => (
              <tr key={String(a.id)}><td><b>{String(a.name)}</b><br /><span className="muted" style={{ fontSize: 13 }}>{String(a.note || "")}</span></td><td>{inr(Number(a.amount))}</td>
                <td><form action={deleteAdvance}><input type="hidden" name="id" value={String(a.id)} /><button className="app-btn sm" title="Delete">✕</button></form></td></tr>
            ))}</tbody></table>
          )}
        </div>
      </div>
    </>
  );
}
