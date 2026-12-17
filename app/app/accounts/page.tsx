import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { bizId, requireModule, monthIST, todayIST, inr } from "@/lib/biz";
import { accountsSummary, EXPENSE_CATS } from "@/lib/accounts";
import { deleteExpense, saveExpense } from "./actions";

export const metadata = { title: "Accounts & GST" };
type R = Record<string, string | number | null>;

export default async function Accounts({ searchParams }: { searchParams: Promise<{ month?: string; tab?: string; edit?: string }> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  const month = /^\d{4}-\d{2}$/.test(sp.month || "") ? sp.month! : monthIST();
  const tab = ["overview", "expenses", "gst"].includes(sp.tab || "") ? sp.tab! : "overview";
  const sql = requireSql();
  const ctx = requireModule("accounts");
  const [{ biz: b }, s, expenses] = await Promise.all([
    ctx,
    accountsSummary(id, month, ctx.then((c) => !!c.biz.gst_inclusive)),
    tab === "expenses"
      ? (sql`SELECT id, to_char(date, 'YYYY-MM-DD') AS date, category, vendor, amount, gst_amount, payment_mode, note FROM expenses
             WHERE business_id = ${id} AND to_char(date, 'YYYY-MM') = ${month} ORDER BY date DESC, id DESC` as Promise<R[]>)
      : Promise.resolve([] as R[]),
  ]);
  const ed = sp.edit ? expenses.find((e) => String(e.id) === sp.edit) : undefined;
  const maxTrend = Math.max(1, ...s.trend.map((t) => Math.max(t.sales, t.costs)));
  const tabLink = (t: string) => `/app/accounts?tab=${t}&month=${month}`;

  return (
    <>
      <div className="app-top">
        <div><h1>Accounts &amp; GST</h1><p className="muted" style={{ margin: 0 }}>Sales come from POS bills and logged visits. Add your expenses to see profit and GST payable.</p></div>
        <form style={{ display: "flex", gap: 8 }}><input type="hidden" name="tab" value={tab} /><input type="month" name="month" defaultValue={month} style={{ width: "auto" }} /><button className="app-btn sm">Go</button></form>
      </div>
      <div className="chips">
        {[["overview", "Overview"], ["expenses", "Expenses"], ["gst", "GST"]].map(([k, l]) => <Link key={k} href={tabLink(k)}><button className={tab === k ? "on" : ""}>{l}</button></Link>)}
      </div>

      {tab === "overview" && (
        <>
          <div className="stat-grid">
            <div className="app-card stat"><div className="k">Sales</div><div className="v">{inr(Math.round(s.sales))}</div><div className="s">{s.bills} bills · {inr(Math.round(s.visitSales))} from visits</div></div>
            <div className="app-card stat"><div className="k">Expenses</div><div className="v">{inr(Math.round(s.expenses + s.salaries))}</div><div className="s">{inr(Math.round(s.salaries))} salaries</div></div>
            <div className="app-card stat"><div className="k">Profit (before tax)</div><div className="v" style={{ color: s.profit < 0 ? "var(--a-erf)" : undefined }}>{inr(Math.round(s.profit))}</div><div className="s">GST taken out of sales and costs</div></div>
            <div className="app-card stat"><div className="k">{s.gstPayable < 0 ? "GST credit" : "GST payable"}</div><div className="v">{inr(Math.abs(Math.round(s.gstPayable)))}</div><div className="s">{s.gstPayable < 0 ? "you paid more GST on expenses than you collected" : "collected − paid on expenses"}</div></div>
          </div>
          <div className="dash-grid">
            <div className="app-card">
              <h2>Last 6 months</h2>
              <div className="trend">{s.trend.map((t) => (
                <div key={t.month} className="tcol" title={`Sales ${inr(t.sales)} · Costs ${inr(t.costs)} · Profit ${inr(t.profit)}`}>
                  <div className="tbars"><i style={{ height: `${(t.sales / maxTrend) * 100}%` }} className="s" /><i style={{ height: `${(t.costs / maxTrend) * 100}%` }} className="c" /></div>
                  <span>{new Date(t.month + "-01T00:00:00").toLocaleDateString("en-IN", { month: "short" })}</span>
                </div>
              ))}</div>
              <p className="muted" style={{ fontSize: 13, margin: "8px 0 0" }}><span className="legend s" /> Sales <span className="legend c" /> Expenses + salaries</p>
            </div>
            <div className="app-card">
              <h2>Expenses by category</h2>
              {s.byCat.length === 0 ? <p className="muted">No expenses this month. <Link className="u" href={tabLink("expenses")}>Add one</Link>.</p> : (
                <ul className="attn">{s.byCat.map((c) => <li key={c.category} style={{ display: "flex", justifyContent: "space-between" }}><span>{c.category}</span><b>{inr(Math.round(c.total))}</b></li>)}</ul>
              )}
            </div>
          </div>
        </>
      )}

      {tab === "expenses" && (
        <div className="app-two">
          <div className="app-card">
            <h2>{ed ? "Edit expense" : "Add an expense"}</h2>
            <ActionForm action={saveExpense} submit={ed ? "Save" : "Add expense"} key={String(ed?.id ?? "new")}>
              {ed && <input type="hidden" name="id" value={String(ed.id)} />}
              <div className="row">
                <label>Date<input name="date" type="date" required defaultValue={String(ed?.date ?? (month === monthIST() ? todayIST() : `${month}-01`))} /></label>
                <label>Category<select name="category" defaultValue={String(ed?.category ?? "Stock & supplies")}>{EXPENSE_CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
              </div>
              <div className="row">
                <label>Amount ₹ (total paid)<input name="amount" type="number" min={0} step="0.01" required defaultValue={ed ? Number(ed.amount) : ""} /></label>
                <label>GST in this amount ₹<input name="gst_amount" type="number" min={0} step="0.01" defaultValue={ed ? Number(ed.gst_amount) : ""} /></label>
              </div>
              <div className="row">
                <label>Vendor<input name="vendor" maxLength={120} defaultValue={String(ed?.vendor ?? "")} /></label>
                <label>Paid by<select name="payment_mode" defaultValue={String(ed?.payment_mode ?? "cash")}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank</option><option value="card">Card</option></select></label>
              </div>
              <label>Note<input name="note" maxLength={300} defaultValue={String(ed?.note ?? "")} /></label>
            </ActionForm>
            {ed && <p style={{ marginTop: 10 }}><Link className="u" href={tabLink("expenses")}>Cancel editing</Link></p>}
          </div>
          <div className="app-card" style={{ overflowX: "auto" }}>
            <div className="app-top" style={{ marginBottom: 10 }}><h2 style={{ margin: 0 }}>Expenses · {month}</h2><a className="app-btn sm" href={`/api/biz/expenses?month=${month}`}>Export CSV</a></div>
            {expenses.length === 0 ? <p className="muted">No expenses this month.</p> : (
              <table>
                <thead><tr><th>Date</th><th>Category</th><th>Vendor</th><th>Amount</th><th>GST</th><th>Paid by</th><th></th></tr></thead>
                <tbody>{expenses.map((e) => (
                  <tr key={String(e.id)}>
                    <td>{String(e.date)}</td><td>{String(e.category)}</td><td>{String(e.vendor || "—")}</td>
                    <td>{inr(Number(e.amount))}</td><td>{Number(e.gst_amount) ? inr(Number(e.gst_amount)) : "—"}</td><td>{String(e.payment_mode).toUpperCase()}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <Link className="app-btn sm" href={`${tabLink("expenses")}&edit=${e.id}`}>Edit</Link>{" "}
                      <form action={deleteExpense} style={{ display: "inline" }}><input type="hidden" name="id" value={String(e.id)} /><button className="app-btn sm" title="Delete">✕</button></form>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === "gst" && (
        <>
          <div className="stat-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
            <div className="app-card stat"><div className="k">Output GST (collected)</div><div className="v">{inr(s.gstCollected)}</div></div>
            <div className="app-card stat"><div className="k">Input GST (on expenses)</div><div className="v">{inr(s.inputGst)}</div></div>
            <div className="app-card stat"><div className="k">{s.gstPayable < 0 ? "Net GST credit" : "Net GST payable"}</div><div className="v">{inr(Math.abs(s.gstPayable))}</div></div>
          </div>
          <div className="app-card" style={{ overflowX: "auto" }}>
            <h2>Sales by GST rate · {month}</h2>
            <p className="muted" style={{ marginTop: 0 }}>{b.gstin ? `GSTIN ${b.gstin}` : <>No GSTIN saved. Add it under <Link className="u" href="/app/qr-menu">QR menu → Bill details</Link>.</>} Intra-state split (CGST + SGST). Share this with your accountant for GSTR-1 / 3B.</p>
            {s.gstByRate.length === 0 ? <p className="muted">No POS bills this month.</p> : (
              <table>
                <thead><tr><th>Rate</th><th>Taxable value</th><th>CGST</th><th>SGST</th><th>Total tax</th></tr></thead>
                <tbody>{s.gstByRate.map((g) => <tr key={g.rate}><td>{g.rate}%</td><td>{inr(g.taxable)}</td><td>{inr(g.cgst)}</td><td>{inr(g.sgst)}</td><td><b>{inr(g.tax)}</b></td></tr>)}</tbody>
              </table>
            )}
          </div>
        </>
      )}
    </>
  );
}
