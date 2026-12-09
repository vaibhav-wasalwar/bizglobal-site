import InviteStaff from "@/components/InviteStaff";
import { requireSql } from "@/lib/db";
import { fmtDate, bizId, requireBusiness } from "@/lib/biz";

type R = Record<string, string | number | Date | null>;

export default async function Team() {
  const id = await bizId();
  const sql = requireSql();
  const [{ me, biz }, staff] = await Promise.all([requireBusiness(), sql`SELECT name, email, role, last_login_at FROM users WHERE business_id = ${id} AND kind = 'business' ORDER BY role DESC, id` as Promise<R[]>]);
  return (
    <>
      <div className="app-top"><div><h1>Team &amp; invites</h1><p className="muted" style={{ margin: 0 }}>People who can sign in to {biz.name}.</p></div></div>
      <div className="app-two">
        <div className="app-card">
          <h2>Invite staff</h2>
          {me.role === "owner" ? <InviteStaff /> : <p className="muted">Ask the owner for an invite code.</p>}
        </div>
        <div className="app-card" style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>Name</th><th>Role</th><th>Last sign-in</th></tr></thead>
            <tbody>{staff.map((s, i) => (
              <tr key={i}><td><b>{String(s.name)}</b><br /><span className="muted" style={{ fontSize: 13 }}>{String(s.email)}</span></td><td>{String(s.role)}</td><td>{s.last_login_at ? fmtDate(s.last_login_at) : "—"}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </>
  );
}
