import Link from "next/link";
import { requireSql } from "@/lib/db";
import { fmtDate } from "@/lib/biz";
import { ACTION_PERMS, canView, LEVEL_LABEL, MODULE_PERMS, requireTeam, roleLabel } from "@/lib/team";

export const metadata = { title: "Team workspace" };

export default async function TeamHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const [{ me, perms }, sp] = await Promise.all([requireTeam(), searchParams]);
  const sql = requireSql();
  const [[c], mine] = await Promise.all([
    sql`SELECT (SELECT count(*) FROM businesses)::int AS businesses,
               (SELECT count(*) FROM users WHERE kind = 'team' AND active)::int AS team,
               (SELECT count(*) FROM leads WHERE created_at > now() - interval '30 days')::int AS leads,
               (SELECT count(*) FROM demo_requests WHERE status = 'new')::int AS demos`,
    me.id ? sql`SELECT created_at, action, target, details FROM audit_log WHERE actor_id = ${me.id} ORDER BY created_at DESC LIMIT 6` : Promise.resolve([]),
  ]);
  const hour = new Date(Date.now() + 5.5 * 3600e3).getUTCHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const denied = MODULE_PERMS.find((p) => p.key === sp.denied);

  return (
    <>
      <div className="app-top">
        <div><h1>{hello}, {me.name.split(" ")[0]}</h1><p className="muted" style={{ margin: 0 }}>You are signed in as <b>{roleLabel(me.role)}</b>. The full dashboard with live monitoring is the next module.</p></div>
      </div>
      {denied && <div className="msg err" style={{ marginBottom: 16 }}>Your role doesn&apos;t have access to {denied.label}. Ask the super admin if you need it.</div>}
      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="app-card stat"><div className="k">Businesses on BizGlobal</div><div className="v">{c.businesses}</div></div>
        <div className="app-card stat"><div className="k">Active team members</div><div className="v">{c.team}</div></div>
        <div className="app-card stat"><div className="k">Call-back requests · 30 days</div><div className="v">{c.leads}</div></div>
        <div className="app-card stat"><div className="k">New demo bookings</div><div className="v">{c.demos}</div></div>
      </div>
      <div className="app-two">
        <div className="app-card">
          <h2>What your role can do</h2>
          <table>
            <tbody>
              {MODULE_PERMS.map((p) => (
                <tr key={p.key}><td>{p.label}</td><td style={{ textAlign: "right" }}>{canView(perms, p.key) ? <span className="badge g">{LEVEL_LABEL[perms[p.key]]}</span> : <span className="muted">No access</span>}</td></tr>
              ))}
              {ACTION_PERMS.filter((p) => perms[p.key] === "yes").map((p) => (
                <tr key={p.key}><td>{p.label}</td><td style={{ textAlign: "right" }}><span className="badge b">Allowed</span></td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="app-card">
          <h2>Your recent activity</h2>
          {mine.length === 0 ? <p className="muted">Nothing yet.</p> : (
            <table><tbody>{(mine as Record<string, string | Date>[]).map((r, i) => (
              <tr key={i}><td className="muted" style={{ whiteSpace: "nowrap" }}>{fmtDate(r.created_at)}</td><td><b>{String(r.action)}</b> {String(r.target)}<br /><span className="muted" style={{ fontSize: 13 }}>{String(r.details)}</span></td></tr>
            ))}</tbody></table>
          )}
          {canView(perms, "audit") && <p style={{ marginTop: 12 }}><Link className="u" href="/team/audit">Open the full audit log</Link></p>}
        </div>
      </div>
    </>
  );
}
