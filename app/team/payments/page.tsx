import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { inr, monthIST } from "@/lib/biz";
import { canView, requirePerm } from "@/lib/team";
import { cycleLabel, modeLabel, shortDay } from "@/lib/subscriptions";
import { BIZ_MODULES, TEMPLATES } from "@/lib/modules";
import { statusLabel, statusTone } from "../businesses/data";
import { billingRows, paymentsOwnOnly, type BillRow } from "./data";
import { savePlan } from "./actions";

export const metadata = { title: "Plans & payments" };
type R = Record<string, unknown>;

const TABS = [["due", "Due & trials"], ["subs", "All subscriptions"], ["payments", "Payments"], ["plans", "Plans"]] as const;
const DUE_FILTERS = [["all", "All due"], ["trial", "Trial ending"], ["renewal", "Renewal due"], ["overdue", "Overdue"], ["mine", "My clients"]] as const;
const isDue = (r: BillRow) => ["trial_over", "trial_ending", "overdue", "renewal"].includes(r.due.kind);

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ tab?: string; f?: string; q?: string }> }) {
  const [{ me, perms }, sp] = await Promise.all([requirePerm("payments"), searchParams]);
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "due";
  const filter = DUE_FILTERS.some(([k]) => k === sp.f) ? sp.f! : "all";
  const q = (sp.q ?? "").trim().toLowerCase();
  const own = paymentsOwnOnly(perms);
  const sql = requireSql();
  const month = monthIST();
  const [rows, payments, plans, [month_sum]] = await Promise.all([
    billingRows(me, perms),
    sql`SELECT p.*, p.paid_on::text AS paid, p.period_start::text AS ps, p.period_end::text AS pe, b.name AS biz_name, pl.name AS plan_name
        FROM payments p JOIN businesses b ON b.id = p.business_id LEFT JOIN plans pl ON pl.id = p.plan_id
        WHERE ${!own} OR b.account_manager_id = ${me.id ?? -1} OR b.sold_by = ${me.id ?? -1}
        ORDER BY p.created_at DESC LIMIT ${tab === "payments" ? 300 : 8}` as Promise<R[]>,
    sql`SELECT pl.*, (SELECT count(*)::int FROM businesses b WHERE b.plan_id = pl.id AND b.status IN ('trial', 'active')) AS on_plan,
               (SELECT count(*)::int FROM businesses b WHERE b.plan_id = pl.id AND b.status = 'active') AS paying
        FROM plans pl WHERE pl.active ORDER BY pl.sort` as Promise<R[]>,
    sql`SELECT coalesce(sum(amount), 0)::int AS total, count(*)::int AS n, count(*) FILTER (WHERE cycle = 'yearly')::int AS yearly
        FROM payments p JOIN businesses b ON b.id = p.business_id
        WHERE p.status = 'recorded' AND to_char(p.paid_on, 'YYYY-MM') = ${month}
          AND (${!own} OR b.account_manager_id = ${me.id ?? -1} OR b.sold_by = ${me.id ?? -1})` as Promise<R[]>,
  ]);

  const paying = rows.filter((r) => r.status === "active" && r.paid_until && r.due.kind !== "overdue");
  const mrr = paying.reduce((s, r) => s + (r.cycle === "yearly" ? Math.round(r.price / 12) : r.price), 0);
  const trialsSoon = rows.filter((r) => r.due.kind === "trial_ending");
  const overdue = rows.filter((r) => r.due.kind === "overdue" || r.due.kind === "trial_over");
  const due = rows.filter(isDue).sort((a, b) => a.due.days - b.due.days);
  const shownDue = due.filter((r) =>
    filter === "trial" ? r.due.kind === "trial_ending" || r.due.kind === "trial_over"
    : filter === "renewal" ? r.due.kind === "renewal"
    : filter === "overdue" ? r.due.kind === "overdue" || r.due.kind === "trial_over"
    : filter === "mine" ? r.am_id === me.id || r.sold_by === me.id : true);
  const subs = rows.filter((r) => !q || `${r.name} ${r.city} ${r.plan_name ?? ""}`.toLowerCase().includes(q));
  const canRecord = perms.record_payment === "yes";
  const canPrice = perms.payments === "full";
  const canExport = perms.export === "yes";

  const table = (list: BillRow[], empty: string) => list.length === 0 ? <p className="muted" style={{ textAlign: "center", padding: "30px 0" }}>{empty}</p> : (
    <div className="mon-scroll"><table className="mon-table">
      <thead><tr><th>Business</th><th>Plan</th><th>Status</th><th>{tab === "subs" ? "Paid up to / trial ends" : "Ends / due"}</th><th>Amount</th><th>Account manager</th><th></th></tr></thead>
      <tbody>{list.map((r) => (
        <tr key={r.id}>
          <td><Link href={`/team/payments/${r.id}`}><b>{r.name}</b></Link><br /><span className="muted" style={{ fontSize: 13 }}>{[r.city, r.source === "signup" ? "signed up online" : r.source ? "from lead" : ""].filter(Boolean).join(" · ") || "–"}</span></td>
          <td>{r.plan_name ?? <span className="muted">Not set</span>}<br /><span className="muted" style={{ fontSize: 13 }}>{cycleLabel(r.cycle)}</span></td>
          <td>{r.status === "trial" || r.status === "active" ? <span className={`badge ${r.due.tone}`}>{r.due.kind === "paid" ? "Active" : r.due.label}</span> : <span className={`badge ${statusTone(r.status)}`}>{statusLabel(r.status)}</span>}</td>
          <td>{r.status === "trial" ? <><b>{shortDay(r.trial)}</b><br /><span className="muted" style={{ fontSize: 13 }}>trial{r.promo ? ` · promo ${r.promo} asked` : ""}</span></>
            : r.paid_until ? <b>{shortDay(r.paid_until)}</b> : <span className="muted">–</span>}</td>
          <td>{r.plan_name ? inr(r.price) : "–"}</td>
          <td>{r.am_name ?? <span className="muted">Unassigned</span>}</td>
          <td style={{ textAlign: "right" }}>{canRecord && (r.status === "trial" || r.status === "active")
            ? <Link href={`/team/payments/${r.id}`} className={`app-btn sm${r.due.tone === "r" || r.due.days <= 0 ? " pri" : ""}`}>Record payment</Link>
            : <Link href={`/team/payments/${r.id}`} className="app-btn sm">Open</Link>}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );

  return (
    <>
      <div className="app-top">
        <div>
          <h1>Plans & payments</h1>
          <p className="muted" style={{ margin: 0 }}>Who is on trial, who has to pay, and every payment the team has collected{own ? " (your clients)" : ""}.</p>
        </div>
        {canRecord && <Link href="/team/payments?tab=subs" className="app-btn pri">+ Record payment</Link>}
      </div>

      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Monthly recurring revenue</div><div className="v">{inr(mrr)}</div><div className="s">{paying.length} paying business{paying.length === 1 ? "" : "es"}</div></div>
        <div className="app-card stat"><div className="k">Collected this month</div><div className="v">{inr(Number(month_sum?.total ?? 0))}</div><div className="s">{Number(month_sum?.n ?? 0)} payment{Number(month_sum?.n) === 1 ? "" : "s"} · {Number(month_sum?.yearly ?? 0)} yearly</div></div>
        <div className="app-card stat"><div className="k">Trials ending in 3 days</div><div className="v">{trialsSoon.length}</div><div className="s">{trialsSoon.filter((r) => r.due.days === 0).length > 0 ? <span className="badge o">{trialsSoon.filter((r) => r.due.days === 0).length} end today</span> : "none today"}</div></div>
        <div className="app-card stat"><div className="k">Payment overdue</div><div className="v">{overdue.length}</div><div className="s">{overdue.length ? <span className="badge r">{inr(overdue.reduce((s, r) => s + (r.plan_name ? r.price : 0), 0))} pending</span> : "all paid up"}</div></div>
      </div>

      <div className="m5-tabs">{TABS.map(([k, l]) => <Link key={k} href={`/team/payments?tab=${k}`} className={tab === k ? "on" : ""}>{l}{k === "due" ? ` (${due.length})` : ""}</Link>)}</div>

      {tab === "due" && (
        <>
          <div className="chips">{DUE_FILTERS.map(([k, l]) => <Link key={k} href={`/team/payments?tab=due&f=${k}`} className={filter === k ? "on" : ""}>{l}</Link>)}</div>
          <div className="app-card">
            {table(shownDue, "Nothing due right now. Trials ending in the next 3 days, renewals in the next 7 days and overdue payments show here.")}
            <p className="muted" style={{ fontSize: 13.5, margin: "12px 0 0" }}>Nothing locks by itself. If a business doesn&apos;t pay, a manager can set it to Paused on its business page.</p>
          </div>
        </>
      )}

      {tab === "subs" && (
        <>
          <form className="mon-tools" action="/team/payments" style={{ marginBottom: 14 }}>
            <input type="hidden" name="tab" value="subs" />
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Search business, city, plan" />
            <button className="app-btn sm">Search</button>
          </form>
          <div className="app-card">{table(subs, "No businesses found.")}</div>
        </>
      )}

      {tab === "plans" && (
        <div className="m5-grid3">
          {plans.map((p) => {
            const tpl = TEMPLATES.find((t) => t.key === String(p.slug))?.modules;
            return (
              <div key={String(p.id)} className="app-card m5-plan">
                <h3>{String(p.name)} {p.popular ? <span className="badge o">Popular</span> : null}</h3>
                <div className="p">{inr(Number(p.price_monthly))}<span className="muted" style={{ fontSize: 14 }}>/month</span></div>
                <div className="muted">{inr(Number(p.price_yearly))}/year · {Number(p.on_plan)} business{Number(p.on_plan) === 1 ? "" : "es"} on it ({Number(p.paying)} paying)</div>
                {tpl && <ul><li>{tpl.length} modules: {tpl.map((k) => BIZ_MODULES.find((m) => m.key === k)?.label ?? k).join(", ")}</li></ul>}
                {canPrice ? (
                  <details><summary className="app-btn sm" style={{ display: "inline-flex" }}>Edit prices</summary>
                    <ActionForm action={savePlan} submit="Save prices" resetOnSuccess={false}>
                      <input type="hidden" name="plan_id" value={String(p.id)} />
                      <div className="row"><label>₹ per month<input name="price_monthly" type="number" min={1} defaultValue={String(p.price_monthly)} /></label>
                        <label>₹ per year<input name="price_yearly" type="number" min={1} defaultValue={String(p.price_yearly)} /></label></div>
                    </ActionForm>
                  </details>
                ) : <p className="muted" style={{ fontSize: 13, margin: 0 }}>Only the super admin can change prices.</p>}
              </div>
            );
          })}
        </div>
      )}
      {tab === "plans" && <p className="muted" style={{ fontSize: 13.5 }}>A new price is used for new payments and on the website. Businesses already paid keep their price until they renew.</p>}

      {(tab === "payments" || tab === "plans") && (
        <div className="app-card" style={{ marginTop: tab === "plans" ? 18 : 0 }}>
          <div className="row-between"><h2>{tab === "plans" ? "Recent payments" : "All payments"}</h2>
            {canExport && canView(perms, "payments") && <a href="/team/payments/export" className="app-btn sm">Export CSV</a>}</div>
          {payments.length === 0 ? <p className="muted">No payments recorded yet.</p> : (
            <div className="mon-scroll"><table className="mon-table">
              <thead><tr><th>Receipt</th><th>Business</th><th>Plan</th><th>Period</th><th>Paid on</th><th>Mode</th><th>Amount</th><th>Recorded by</th></tr></thead>
              <tbody>{payments.map((p) => {
                const isVoid = p.status === "void";
                return (
                  <tr key={String(p.id)}>
                    <td>{String(p.receipt_no)}</td>
                    <td><Link href={`/team/payments/${p.business_id}`}><b>{String(p.biz_name)}</b></Link> {isVoid && <span className="badge r">void</span>}</td>
                    <td>{String(p.plan_name ?? "–")} · {cycleLabel(String(p.cycle)).toLowerCase()}</td>
                    <td className="muted">{isVoid ? "—" : `${shortDay(String(p.ps))} → ${shortDay(String(p.pe))}`}</td>
                    <td className="muted">{shortDay(String(p.paid))}</td>
                    <td>{modeLabel(String(p.mode))}</td>
                    <td>{isVoid ? <s className="muted">{inr(Number(p.amount))}</s> : <b>{inr(Number(p.amount))}</b>}</td>
                    <td className="muted">{String(p.recorded_by_name)}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </div>
      )}
    </>
  );
}
