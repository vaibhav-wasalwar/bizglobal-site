import Link from "next/link";
import { notFound } from "next/navigation";
import { inr, fmtDate } from "@/lib/biz";
import { requireSql } from "@/lib/db";
import { canView, requirePerm, seesAll } from "@/lib/team";
import { ago, businessDays, businessMetrics, HEALTH_LABEL, HEALTH_TONE, USAGE } from "@/lib/monitor";

export const metadata = { title: "Business monitoring" };

export default async function BizMonitor({ params }: { params: Promise<{ id: string }> }) {
  const [{ me, perms }, { id }] = await Promise.all([requirePerm("dashboard"), params]);
  const bid = Number(id);
  if (!Number.isInteger(bid) || bid <= 0) notFound();
  const [all, days, owners] = await Promise.all([
    businessMetrics(seesAll(perms, "dashboard") ? null : me.id ?? -1),
    businessDays(bid),
    requireSql()`SELECT name, email, phone, role, last_login_at FROM users WHERE business_id = ${bid} AND kind = 'business' ORDER BY role = 'owner' DESC, id` as Promise<Record<string, unknown>[]>,
  ]);
  const b = all.find((x) => x.id === bid);
  if (!b) notFound();
  const maxBills = Math.max(1, ...days.map((d) => d.bills));
  const niceMax = Math.ceil(maxBills / 5) * 5;

  return (
    <>
      <div className="app-top">
        <div>
          <p style={{ margin: "0 0 4px" }}><Link href="/team/monitoring" className="muted">← Data monitoring</Link></p>
          <h1>{b.name} <span className={`badge ${HEALTH_TONE[b.health]}`} style={{ verticalAlign: "middle" }}>{HEALTH_LABEL[b.health]}</span></h1>
          <p className="muted" style={{ margin: 0 }}>{b.city || "No city"} · joined {fmtDate(b.created_at)} · last active {ago(b.last_active)}</p>
        </div>
        {canView(perms, "businesses") && <Link href={`/team/businesses/${b.id}`} className="app-btn">Account & modules</Link>}
      </div>

      {b.alerts.length > 0 && (
        <div className="app-card" style={{ marginBottom: 18 }}>
          <h2>Alerts</h2>
          <ul className="attn">{b.alerts.map((a, i) => <li key={i}><span className={`badge ${a.tone}`}>{a.tone === "r" ? "Call today" : a.tone === "o" ? "Keep an eye" : "Info"}</span> {a.text}</li>)}</ul>
        </div>
      )}

      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Bills today</div><div className="v">{b.bills_today}</div><div className="s">{inr(Math.round(b.revenue_today))}</div></div>
        <div className="app-card stat"><div className="k">Bills · 7 days</div><div className="v">{b.bills_7}</div><div className="s">{b.bills_prev7} the week before</div></div>
        <div className="app-card stat"><div className="k">Revenue · 30 days</div><div className="v">{inr(Math.round(b.revenue_30))}</div><div className="s">{b.bills_30} bills</div></div>
        <div className="app-card stat"><div className="k">Customers</div><div className="v">{b.customers}</div><div className="s">{b.visits_30} visits · 30 days</div></div>
      </div>

      <div className="dash-grid">
        <div className="app-card">
          <div className="row-between"><h2>Bills per day</h2><span className="muted" style={{ fontSize: 14 }}>Last 30 days</span></div>
          <div className="chart">
            <span className="chart-max">{niceMax} bills</span>
            {days.map((d, i) => (
              <div key={d.label} className={`bar${i === days.length - 1 ? " today" : ""}`}
                style={{ height: `${(d.bills / niceMax) * 100}%` }} data-tip={`${d.label}: ${d.bills} bills · ${inr(Math.round(d.revenue))}`} />
            ))}
          </div>
          <div className="chart-x"><span>{days[0]?.label}</span><span>{days[15]?.label}</span><span>Today</span></div>
        </div>
        <div className="app-card">
          <h2>Modules in use</h2>
          <div className="mod-flags">
            {USAGE.map((u) => <span key={u.key} className={`badge ${b.uses[u.key] ? "g" : "n"}`}>{b.uses[u.key] ? "✓" : "–"} {u.label}</span>)}
          </div>
          <p className="muted" style={{ fontSize: 13.5, marginTop: 12 }}>Green = used in the last 30 days. Switch modules on or off under Account & modules.</p>
          <h2 style={{ marginTop: 18 }}>Other signals</h2>
          <table><tbody>
            <tr><td>Orders · 30 days</td><td style={{ textAlign: "right" }}>{b.orders_30} ({b.qr_orders_30} from QR menu)</td></tr>
            <tr><td>Low ratings not handled · 7 days</td><td style={{ textAlign: "right" }}>{b.low_ratings_7}</td></tr>
            <tr><td>WhatsApp sent · 30 days</td><td style={{ textAlign: "right" }}>{b.wa_sent_30}</td></tr>
            <tr><td>WhatsApp failed · 24 h</td><td style={{ textAlign: "right" }}>{b.wa_failed_24h}</td></tr>
          </tbody></table>
        </div>
      </div>

      <div className="app-card">
        <h2>Business logins</h2>
        {owners.length === 0 ? <p className="muted">No logins for this business.</p> : (
          <table>
            <thead><tr><th>Name</th><th>Role</th><th>Contact</th><th>Last sign-in</th></tr></thead>
            <tbody>{owners.map((o, i) => (
              <tr key={i}><td><b>{String(o.name || "–")}</b></td><td>{String(o.role)}</td><td className="muted">{String(o.email || (o.phone ? `+${o.phone}` : "–"))}</td><td className="muted">{ago((o.last_login_at as Date) || null)}</td></tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
