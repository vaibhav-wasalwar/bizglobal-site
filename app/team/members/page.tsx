import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { fmtDate } from "@/lib/biz";
import { ACTION_PERMS, canEdit, isActionPerm, LEVEL_LABEL, LEVELS, MODULE_PERMS, requirePerm, ROLE_LABEL, ROLES, roleLabel, type Perms } from "@/lib/team";
import { saveMember, savePermissions, unlockMember } from "./actions";

export const metadata = { title: "Team & roles" };
type R = Record<string, string | number | boolean | Date | null>;
const ROLE_BADGE: Record<string, string> = { admin: "o", manager: "b", sales: "n", support: "n" };
const LEVEL_BADGE: Record<string, string> = { full: "o", all: "b", own: "g", view: "n", yes: "g" };

function Cell({ v }: { v: string }) {
  return v === "none" || v === "no" ? <span className="muted">—</span> : <span className={`badge ${LEVEL_BADGE[v] ?? "n"}`}>{LEVEL_LABEL[v] ?? v}</span>;
}

export default async function Members({ searchParams }: { searchParams: Promise<{ edit?: string; saved?: string }> }) {
  const [{ me, perms, matrix }, sp] = await Promise.all([requirePerm("team"), searchParams]);
  const rows = (await requireSql()`
    SELECT id, name, email, phone, role, active, last_login_at, (locked_until > now()) AS locked
    FROM users WHERE kind = 'team'
    ORDER BY active DESC, array_position(ARRAY['admin','manager','sales','support'], role), name`) as R[];
  const editable = canEdit(perms, "team");
  const ed = sp.edit ? rows.find((r) => String(r.id) === sp.edit) : undefined;
  const isAdmin = me.role === "admin";
  const roles = ROLES.filter((r) => isAdmin || r !== "admin");
  const active = rows.filter((r) => r.active).length;

  return (
    <>
      <div className="app-top">
        <div><h1>Team &amp; roles</h1><p className="muted" style={{ margin: 0 }}>{active} active member{active === 1 ? "" : "s"} · 4 roles · {isAdmin ? "you can change everything here" : editable ? "you can add and edit members" : "view only"}</p></div>
      </div>
      {sp.saved && <div className="msg ok" style={{ marginBottom: 16 }}>Saved.</div>}
      <div className="team-grid">
        <div style={{ display: "grid", gap: 18 }}>
          <div className="app-card">
            <h2>Members</h2>
            {rows.length === 0 && <p className="muted">No team logins yet.</p>}
            {rows.map((r) => (
              <div key={String(r.id)} className={`team-member${r.active ? "" : " off"}`}>
                <span className="team-av" style={{ background: r.role === "admin" ? "#f08a24" : r.role === "manager" ? "#2f6bc4" : r.role === "sales" ? "#3e9b4f" : "#e5484d", color: "#fff" }}>
                  {String(r.name || r.email).split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
                </span>
                <div className="grow">
                  <b>{String(r.name || r.email)}</b>
                  <div className="muted" style={{ fontSize: 12.5 }}>{r.last_login_at ? `Last login ${fmtDate(r.last_login_at)}` : "Never signed in"}</div>
                </div>
                <span className={`badge ${ROLE_BADGE[String(r.role)] ?? "n"}`}>{roleLabel(String(r.role))}</span>
                {!r.active && <span className="badge r">Off</span>}
                {r.locked && <span className="badge r">Locked</span>}
                {editable && (r.role !== "admin" || isAdmin) && <Link className="u" style={{ fontSize: 13 }} href={`/team/members?edit=${r.id}`}>Edit</Link>}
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
    const opts = isActionPerm(key) ? ["yes", "no"] : LEVELS;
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
        <tr><th colSpan={5} style={{ paddingTop: 18 }}>Sensitive actions</th></tr>
        {ACTION_PERMS.map((p) => <tr key={p.key}><td><b>{p.label}</b></td>{ROLES.map((r) => <td key={r}>{pick(r, p.key)}</td>)}</tr>)}
      </tbody>
    </table>
  );
}
