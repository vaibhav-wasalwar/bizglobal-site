import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { fmtDate } from "@/lib/biz";
import { canEdit, canView, requirePerm, roleLabel } from "@/lib/team";
import { ago } from "@/lib/monitor";
import { canTouchBusiness, STATUSES, statusLabel, statusTone } from "../data";
import { saveAccount, saveModules } from "../actions";
import ModuleSwitches from "../ModuleSwitches";

export const metadata = { title: "Business account" };

export default async function BusinessPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ me, perms }, { id }] = await Promise.all([requirePerm("businesses"), params]);
  const bid = Number(id);
  if (!Number.isInteger(bid) || bid <= 0 || !(await canTouchBusiness(me, perms, bid))) notFound();
  const sql = requireSql();
  const [[b], plans, team, logins, history] = await Promise.all([
    sql`SELECT b.*, b.trial_ends_on::text AS trial,
               (SELECT coalesce(array_agg(module), '{}') FROM business_modules WHERE business_id = b.id AND NOT enabled) AS off
        FROM businesses b WHERE b.id = ${bid}`,
    sql`SELECT id, name, price_monthly FROM plans WHERE active ORDER BY sort`,
    sql`SELECT id, name, role FROM users WHERE kind = 'team' AND active ORDER BY name`,
    sql`SELECT name, email, phone, role, active, last_login_at FROM users WHERE business_id = ${bid} AND kind = 'business' ORDER BY role = 'owner' DESC, id`,
    sql`SELECT created_at, actor_name, action, details FROM audit_log WHERE (meta->>'business_id')::bigint = ${bid} OR (category IN ('modules', 'other') AND target = (SELECT name FROM businesses WHERE id = ${bid}))
        ORDER BY created_at DESC LIMIT 8`,
  ]);
  if (!b) notFound();
  const editAccount = canEdit(perms, "businesses");
  const showModules = canView(perms, "modules");

  return (
    <>
      <div className="app-top">
        <div>
          <p style={{ margin: "0 0 4px" }}><Link href="/team/businesses" className="muted">← Businesses</Link></p>
          <h1>{String(b.name)} <span className={`badge ${statusTone(String(b.status))}`} style={{ verticalAlign: "middle" }}>{statusLabel(String(b.status))}</span></h1>
          <p className="muted" style={{ margin: 0 }}>{String(b.city || "No city")}{b.phone ? ` · +${b.phone}` : ""} · joined {fmtDate(b.created_at)}</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {canView(perms, "payments") && <Link href={`/team/payments/${bid}`} className="app-btn">Plan & payments</Link>}
          {canView(perms, "tickets") && <Link href={`/team/tickets/new?b=${bid}`} className="app-btn">New ticket</Link>}
          {canView(perms, "dashboard") && <Link href={`/team/monitoring/${bid}`} className="app-btn">Usage & health</Link>}
        </div>
      </div>

      <div className="biz-two">
        <div className="app-card">
          <h2>Account</h2>
          {editAccount ? (
            <ActionForm action={saveAccount} submit="Save account" resetOnSuccess={false}>
              <input type="hidden" name="id" value={bid} />
              <label>Status
                <select name="status" defaultValue={String(b.status)}>{STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </label>
              <label>Plan
                <select name="plan_id" defaultValue={String(b.plan_id ?? "")}>
                  <option value="">Not set</option>
                  {(plans as Record<string, unknown>[]).map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.name)} · ₹{String(p.price_monthly)}/month</option>)}
                </select>
              </label>
              <label>Trial ends on<input type="date" name="trial_ends_on" defaultValue={String(b.trial ?? "")} /></label>
              <label>Account manager
                <select name="account_manager_id" defaultValue={String(b.account_manager_id ?? "")}>
                  <option value="">Unassigned</option>
                  {(team as Record<string, unknown>[]).map((t) => <option key={String(t.id)} value={String(t.id)}>{String(t.name)} · {roleLabel(String(t.role))}</option>)}
                </select>
              </label>
              <label>Sold by
                <select name="sold_by" defaultValue={String(b.sold_by ?? "")}>
                  <option value="">Not recorded</option>
                  {(team as Record<string, unknown>[]).map((t) => <option key={String(t.id)} value={String(t.id)}>{String(t.name)}</option>)}
                </select>
              </label>
              <label>Team notes (only the team sees these)<textarea name="team_notes" rows={3} maxLength={2000} defaultValue={String(b.team_notes ?? "")} /></label>
            </ActionForm>
          ) : (
            <table><tbody>
              <tr><td>Status</td><td>{statusLabel(String(b.status))}</td></tr>
              <tr><td>Plan</td><td>{String((plans as Record<string, unknown>[]).find((p) => p.id === b.plan_id)?.name ?? "Not set")}</td></tr>
              <tr><td>Trial ends</td><td>{String(b.trial ?? "–")}</td></tr>
              <tr><td>Account manager</td><td>{String((team as Record<string, unknown>[]).find((t) => String(t.id) === String(b.account_manager_id))?.name ?? "Unassigned")}</td></tr>
              <tr><td>Notes</td><td>{String(b.team_notes || "–")}</td></tr>
            </tbody></table>
          )}
        </div>

        <div style={{ display: "grid", gap: 18 }}>
          {showModules && (
            <div className="app-card">
              <div className="row-between"><h2>Modules</h2>{!canEdit(perms, "modules") && <span className="muted" style={{ fontSize: 14 }}>View only</span>}</div>
              <ModuleSwitches id={bid} off={b.off as string[]} editable={canEdit(perms, "modules")} action={saveModules} />
            </div>
          )}
          <div className="app-card">
            <h2>Business logins</h2>
            {logins.length === 0 ? <p className="muted">No logins yet.</p> : (
              <table>
                <thead><tr><th>Name</th><th>Role</th><th>Contact</th><th>Last sign-in</th></tr></thead>
                <tbody>{(logins as Record<string, unknown>[]).map((o, i) => (
                  <tr key={i}><td><b>{String(o.name || "–")}</b>{!o.active && <span className="badge r" style={{ marginLeft: 6 }}>off</span>}</td><td>{String(o.role)}</td>
                    <td className="muted">{String(o.email || (o.phone ? `+${o.phone}` : "–"))}</td><td className="muted">{ago((o.last_login_at as Date) || null)}</td></tr>
                ))}</tbody>
              </table>
            )}
          </div>
          {canView(perms, "audit") && (
            <div className="app-card">
              <h2>Recent changes by the team</h2>
              {history.length === 0 ? <p className="muted">No changes yet.</p> : (
                <table><tbody>{(history as Record<string, unknown>[]).map((h, i) => (
                  <tr key={i}><td className="muted" style={{ whiteSpace: "nowrap" }}>{fmtDate(h.created_at)}</td><td><b>{String(h.actor_name)}</b> · {String(h.action)}<br /><span className="muted" style={{ fontSize: 13 }}>{String(h.details)}</span></td></tr>
                ))}</tbody></table>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
