import Link from "next/link";
import { requireSql } from "@/lib/db";
import { inr } from "@/lib/biz";
import { canView, MODULE_PERMS, requireTeam, roleLabel, seesAll } from "@/lib/team";
import { ago, businessMetrics, HEALTH_LABEL, HEALTH_ORDER, HEALTH_TONE, platformSummary, USAGE } from "@/lib/monitor";

export const metadata = { title: "Team dashboard" };

export default async function TeamHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const [{ me, perms }, sp] = await Promise.all([requireTeam(), searchParams]);
  const showTeam = canView(perms, "team");
  const sql = requireSql();
  const [biz, { totals: t, days }, team] = await Promise.all([
    businessMetrics(seesAll(perms, "dashboard") ? null : me.id ?? -1),
    platformSummary(),
    showTeam
      ? sql`SELECT u.id, u.name, u.role, u.last_login_at,
                   (SELECT count(*) FROM audit_log a WHERE a.actor_id = u.id AND a.created_at > now() - interval '24 hours')::int AS actions
            FROM users u WHERE u.kind = 'team' AND u.active ORDER BY u.last_login_at DESC NULLS LAST LIMIT 8`
      : Promise.resolve([]),
  ]);

  const hour = new Date(Date.now() + 5.5 * 3600e3).getUTCHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const denied = MODULE_PERMS.find((p) => p.key === sp.denied);

  const count = { risk: 0, watch: 0, healthy: 0, new: 0 };
  biz.forEach((b) => count[b.health]++);
  const attention = biz.filter((b) => b.health === "risk" || b.health === "watch")
    .sort((a, b) => HEALTH_ORDER[a.health] - HEALTH_ORDER[b.health] || b.revenue_30 - a.revenue_30).slice(0, 6);
  const usage = USAGE.map((u) => ({ ...u, n: biz.filter((b) => b.uses[u.key]).length })).sort((a, b) => b.n - a.n);
  const total = Math.max(biz.length, 1);
  const top = [...biz].filter((b) => b.bills_today > 0).sort((a, b) => b.revenue_today - a.revenue_today).slice(0, 5);
  const maxBills = Math.max(1, ...days.map((d) => d.bills));
  const niceMax = Math.ceil(maxBills / 5) * 5;

  return (
    <>
      <div className="app-top">
        <div>
          <h1>{hello}, {me.name.split(" ")[0]}</h1>
          <p className="muted" style={{ margin: 0 }}>How BizGlobal businesses are doing right now. Signed in as <b>{roleLabel(me.role)}</b>.</p>
        </div>
        <Link href="/team/monitoring" className="app-btn pri">Open data monitoring</Link>
      </div>
      {denied && <div className="msg err" style={{ marginBottom: 16 }}>Your role doesn&apos;t have access to {denied.label}. Ask the super admin if you need it.</div>}

      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Businesses</div><div className="v">{t.businesses}</div><div className="s">+{t.new_7} this week</div></div>
        <div className="app-card stat"><div className="k">Billing in last 7 days</div><div className="v">{t.billing_7}</div><div className="s">{Math.round((t.billing_7 / total) * 100)}% of businesses</div></div>
        <div className="app-card stat"><div className="k">Bills today, all businesses</div><div className="v">{t.bills_today}</div><div className="s">{inr(Math.round(t.revenue_today))} billed</div></div>
        <div className="app-card stat"><div className="k">Need attention</div><div className="v">{count.risk + count.watch}</div><div className="s"><span className="badge r">{count.risk} at risk</span> <span className="badge o">{count.watch} watch</span></div></div>
      </div>

      <div className="dash-grid">
        <div className="app-card">
          <div className="row-between"><h2>Bills per day, all businesses</h2><span className="muted" style={{ fontSize: 14 }}>Last 30 days</span></div>
          <div className="chart">
            <span className="chart-max">{niceMax} bills</span>
            {days.map((d, i) => (
              <div key={d.label} className={`bar${i === days.length - 1 ? " today" : ""}`}
                style={{ height: `${(d.bills / niceMax) * 100}%` }} data-tip={`${d.label}: ${d.bills} bills · ${inr(Math.round(d.revenue))}`} />
            ))}
          </div>
          <div className="chart-x"><span>{days[0]?.label}</span><span>{days[15]?.label}</span><span>Today</span></div>
          <h2 style={{ marginTop: 22 }}>Busiest today</h2>
          {top.length === 0 ? <p className="muted">No bills yet today.</p> : (
            <table><tbody>{top.map((b) => (
              <tr key={b.id}><td><Link href={`/team/monitoring/${b.id}`}><b>{b.name}</b></Link> <span className="muted" style={{ fontSize: 13 }}>{b.city}</span></td>
                <td className="muted" style={{ textAlign: "right" }}>{b.bills_today} bill{b.bills_today === 1 ? "" : "s"}</td><td style={{ textAlign: "right" }}><b>{inr(Math.round(b.revenue_today))}</b></td></tr>
            ))}</tbody></table>
          )}
        </div>
        <div className="app-card">
          <div className="row-between"><h2>Needs attention</h2><Link href="/team/monitoring?h=attention" className="muted" style={{ fontSize: 14 }}>See all</Link></div>
          {attention.length === 0 ? (
            <p className="muted" style={{ textAlign: "center", padding: "40px 0" }}>All businesses look fine.</p>
          ) : (
            <ul className="attn">
              {attention.map((b) => (
                <li key={b.id}>
                  <div className="row-between">
                    <Link href={`/team/monitoring/${b.id}`}><b>{b.name}</b></Link>
                    <span className={`badge ${HEALTH_TONE[b.health]}`}>{HEALTH_LABEL[b.health]}</span>
                  </div>
                  <span className="muted">{b.alerts.filter((a) => a.tone !== "b").map((a) => a.text).join(" · ")}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className={showTeam ? "app-two" : ""} style={{ marginBottom: 18 }}>
        <div className="app-card">
          <div className="row-between"><h2>Which modules businesses use</h2><span className="muted" style={{ fontSize: 14 }}>Last 30 days</span></div>
          <div className="usage">
            {usage.map((u) => (
              <div key={u.key} className="usage-row">
                <span>{u.label}</span>
                <span className="usage-bar"><i style={{ width: `${(u.n / total) * 100}%` }} /></span>
                <b>{u.n}/{biz.length}</b>
              </div>
            ))}
          </div>
        </div>
        {showTeam && (
          <div className="app-card">
            <div className="row-between"><h2>Team today</h2><Link href="/team/members" className="muted" style={{ fontSize: 14 }}>Team & roles</Link></div>
            <table>
              <thead><tr><th>Member</th><th>Last sign-in</th><th style={{ textAlign: "right" }}>Actions · 24 h</th></tr></thead>
              <tbody>
                {(team as Record<string, unknown>[]).map((m) => (
                  <tr key={String(m.id)}>
                    <td><b>{String(m.name)}</b><br /><span className="muted" style={{ fontSize: 13 }}>{roleLabel(String(m.role))}</span></td>
                    <td className="muted">{ago((m.last_login_at as Date) || null)}</td>
                    <td style={{ textAlign: "right" }}>{Number(m.actions)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Customers across businesses</div><div className="v">{Number(t.customers).toLocaleString("en-IN")}</div></div>
        <div className="app-card stat"><div className="k">Healthy businesses</div><div className="v">{count.healthy}</div><div className="s">{count.new} new this week</div></div>
        <Link href="/team/leads" className="app-card stat"><div className="k">Open leads</div><div className="v">{t.leads}</div><div className="s">across the team</div></Link>
        <Link href="/team/leads?who=none" className="app-card stat"><div className="k">New leads, not assigned</div><div className="v">{t.demos}</div><div className="s">website & demo bookings</div></Link>
      </div>
    </>
  );
}
