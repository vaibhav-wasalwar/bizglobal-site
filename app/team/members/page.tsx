import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { fmtDate } from "@/lib/biz";
import { ACTION_PERMS, canEdit, canManageMember, isActionPerm, isLeadRole, LEVEL_LABEL, LEVELS, MEMBER_ROLES, MODULE_PERMS, requirePerm, ROLE_LABEL, ROLES, roleLabel, seesAll, type Perms } from "@/lib/team";
import { saveMember, savePermissions, unlockMember } from "./actions";

export const metadata = { title: "Team & roles" };
type R = Record<string, string | number | boolean | Date | null>;
const ROLE_BADGE: Record<string, string> = { admin: "o", manager: "b", project_manager: "g", developer: "g" };
const ROLE_COLOR: Record<string, string> = { admin: "#f08a24", manager: "#2f6bc4", project_manager: "#7a52c7", developer: "#0f8a8a", sales: "#3e9b4f", support: "#e5484d" };
const LEVEL_BADGE: Record<string, string> = { full: "o", all: "b", own: "g", view: "n", yes: "g" };

function Cell({ v }: { v: string }) {
  return v === "none" || v === "no" ? <span className="muted">—</span> : <span className={`badge ${LEVEL_BADGE[v] ?? "n"}`}>{LEVEL_LABEL[v] ?? v}</span>;
}

export default async function Members({ searchParams }: { searchParams: Promise<{ edit?: string; saved?: string }> }) {
  const [{ me, perms, matrix }, sp] = await Promise.all([requirePerm("team"), searchParams]);
  const isAdmin = me.role === "admin";
  const all = seesAll(perms, "team"); // "Own only": just this manager and their team
  const rows = (await requireSql()`
    SELECT u.id, u.name, u.email, u.phone, u.role, u.active, u.manager_id, u.last_login_at, (u.locked_until > now()) AS locked,
           (SELECT m.name FROM users m WHERE m.id = u.manager_id AND m.role = 'manager') AS manager
    FROM users u WHERE u.kind = 'team' AND (${all} OR u.id = ${me.id ?? -1} OR u.manager_id = ${me.id ?? -1})
    ORDER BY u.active DESC, array_position(${[...ROLES]}::text[], u.role), u.name`) as R[];
  const editable = isLeadRole(me.role) && canEdit(perms, "team");
  const canChange = (r: R) => canManageMember(me, perms, { role: r.role, manager_id: r.manager_id });
  const ed = sp.edit ? rows.find((r) => String(r.id) === sp.edit && canChange(r)) : undefined;
  const roles = isAdmin ? ROLES : MEMBER_ROLES;
  const managers = rows.filter((r) => r.role === "manager" && r.active && r.id !== ed?.id);
  const active = rows.filter((r) => r.active).length;

  return (
    <>
      <div className="app-top">
        <div><h1>{all ? "Team & roles" : "My team"}</h1><p className="muted" style={{ margin: 0 }}>{active} active member{active === 1 ? "" : "s"} · {isAdmin ? "you add managers, and you or a manager can add everyone else" : editable ? "you can add and edit your team members" : "view only"}</p></div>
      </div>
      {sp.saved && <div className="msg ok" style={{ marginBottom: 16 }}>Saved.</div>}
      {/* The super admin's permission table has drop-downs for every role, so it gets the full width below. */}
      <div className="team-grid" style={isAdmin ? { gridTemplateColumns: "minmax(0, 1fr)" } : undefined}>
        <div style={{ display: "grid", gap: 18, alignItems: "start", gridTemplateColumns: isAdmin ? "repeat(auto-fit, minmax(min(100%, 320px), 1fr))" : undefined }}>
          <div className="app-card">
            <h2>Members</h2>
            {rows.length === 0 && <p className="muted">No team logins yet.</p>}
            {rows.map((r) => (
              <div key={String(r.id)} className={`team-member${r.active ? "" : " off"}`}>
                <span className="team-av" style={{ background: ROLE_COLOR[String(r.role)] ?? "#6b6f7b", color: "#fff" }}>
                  {String(r.name || r.email).split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
                </span>
                <div className="grow">
                  <b>{String(r.name || r.email)}</b>
                  <div className="muted" style={{ fontSize: 12.5 }}>{r.last_login_at ? `Last login ${fmtDate(r.last_login_at)}` : "Never signed in"}{all && r.manager ? ` · ${r.manager}'s team` : ""}</div>
                </div>
                <span className={`badge ${ROLE_BADGE[String(r.role)] ?? "n"}`}>{roleLabel(String(r.role))}</span>
                {!r.active && <span className="badge r">Off</span>}
                {r.locked && <span className="badge r">Locked</span>}
                {canChange(r) && <Link className="u" style={{ fontSize: 13 }} href={`/team/members?edit=${r.id}`}>Edit</Link>}
              </div>
            ))}
          </div>

          {editable && (
            <div className="app-card">
              <h2>{ed ? `Edit ${ed.name}` : "Add member"}</h2>
              <ActionForm action={saveMember} submit={ed ? "Save changes" : "Add member"} resetOnSuccess={!ed} key={String(ed?.id ?? "new")}>
                {ed && <input type="hidden" name="id" value={String(ed.id)} />}
                <label>Name<input name="name" required maxLength={120} defaultValue={String(ed?.name ?? "")} /></label>
                <label>Work email<input name="email" type="email" required defaultValue={String(ed?.email ?? "")} /></label>
                <label>WhatsApp number (for code sign-in)<input name="phone" inputMode="tel" placeholder="98xxxxxxxx" defaultValue={ed?.phone ? `+${ed.phone}` : ""} /></label>
                <label>Role
                  <select name="role" defaultValue={String(ed?.role ?? "sales")}>
                    {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                </label>
                {isAdmin ? (
                  <label>Works under (not needed for a manager)
                    <select name="manager_id" defaultValue={String(ed?.manager_id ?? "")}>
                      <option value="">No manager</option>
                      {managers.map((m) => <option key={String(m.id)} value={String(m.id)}>{String(m.name || m.email)}</option>)}
                    </select>
                  </label>
                ) : !ed && <p className="muted" style={{ margin: 0, fontSize: 13 }}>They join your team. Only the super admin can add managers.</p>}
                <label>{ed ? "New password (leave empty to keep the current one)" : "Starting password (8+ characters, share it privately)"}
                  <input name="password" type="text" minLength={8} autoComplete="off" required={!ed} />
                </label>
                <label className="check"><input type="checkbox" name="active" defaultChecked={ed ? !!ed.active : true} /> Can sign in</label>
                {ed && <p className="muted" style={{ margin: 0, fontSize: 13 }}>Switching off or setting a new password signs them out everywhere at once.</p>}
              </ActionForm>
              {ed && <p style={{ marginTop: 10, display: "flex", gap: 14, alignItems: "center" }}>
                <Link className="u" href="/team/members">Cancel editing</Link>
                {ed.locked && <form action={unlockMember}><input type="hidden" name="id" value={String(ed.id)} /><button className="app-btn sm">Unlock login</button></form>}
              </p>}
            </div>
          )}

          <div className="app-card">
            <h2>Login security</h2>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8, fontSize: 14.5 }}>
              <li>Password, or a one-time code on WhatsApp</li>
              <li>5 wrong passwords lock the login for 15 minutes</li>
              <li>Team sessions end after 12 hours</li>
              <li>Switching a member off signs them out at once</li>
              <li>Every sign-in and change is kept in the <Link className="u" href="/team/audit">audit log</Link></li>
            </ul>
          </div>
        </div>

        <div className="app-card" style={{ overflowX: "auto" }}>
          <h2>Permissions by role</h2>
          <p className="muted" style={{ marginTop: -6, fontSize: 14 }}>
            Full = everything · All, no delete = everyone&apos;s records but can&apos;t delete · Own only = only records given to them · View = see, not change.
            {isAdmin ? " Change a cell and press Save." : " Only the super admin can change this."}
          </p>
          {isAdmin ? (
            <ActionForm action={savePermissions} submit="Save permissions" resetOnSuccess={false}>
              <Matrix matrix={matrix} edit />
            </ActionForm>
          ) : <Matrix matrix={matrix} />}
        </div>
      </div>
    </>
  );
}

function Matrix({ matrix, edit = false }: { matrix: Record<string, Perms>; edit?: boolean }) {
  const pick = (role: string, key: string) => {
    const v = matrix[role][key as keyof Perms];
    if (!edit || role === "admin") return <Cell v={v} />;
    const opts = isActionPerm(key) ? ["yes", "no"] : key === "team" && !isLeadRole(role) ? ["view", "none"] : LEVELS;
    return (
      <select name={`p.${role}.${key}`} defaultValue={v} aria-label={`${roleLabel(role)}: ${key}`}>
        {opts.map((o) => <option key={o} value={o}>{o === "none" ? "None" : LEVEL_LABEL[o]}</option>)}
      </select>
    );
  };
  return (
    <table className="perm-table">
      <thead><tr><th>Module</th>{ROLES.map((r) => <th key={r}>{ROLE_LABEL[r]}</th>)}</tr></thead>
      <tbody>
        {MODULE_PERMS.map((p) => <tr key={p.key}><td><b>{p.label}</b></td>{ROLES.map((r) => <td key={r}>{pick(r, p.key)}</td>)}</tr>)}
        <tr><th colSpan={ROLES.length + 1} style={{ paddingTop: 18 }}>Sensitive actions</th></tr>
        {ACTION_PERMS.map((p) => <tr key={p.key}><td><b>{p.label}</b></td>{ROLES.map((r) => <td key={r}>{pick(r, p.key)}</td>)}</tr>)}
      </tbody>
    </table>
  );
}
