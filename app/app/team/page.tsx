import InviteStaff from "@/components/InviteStaff";
import { setStaffPrivate } from "./actions";
import { requireSql } from "@/lib/db";
import { fmtDate, bizId, requireBusiness } from "@/lib/biz";

type R = Record<string, string | number | boolean | Date | null>;

export default async function Team() {
  const id = await bizId();
  const sql = requireSql();
  const [{ me, biz }, staff] = await Promise.all([requireBusiness(), sql`SELECT id, name, email, role, staff_private, last_login_at FROM users WHERE business_id = ${id} AND kind = 'business' ORDER BY role DESC, id` as Promise<R[]>]);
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
            <thead><tr><th>Name</th><th>Role</th><th>Last sign-in</th><th>Salaries &amp; documents</th></tr></thead>
            <tbody>{staff.map((s, i) => (
              <tr key={i}><td><b>{String(s.name)}</b><br /><span className="muted" style={{ fontSize: 13 }}>{String(s.email)}</span></td><td>{String(s.role)}</td><td>{s.last_login_at ? fmtDate(s.last_login_at) : "—"}</td>
                <td>{s.role === "owner" ? <span className="badge g">Can see</span> : <>
                  <span className={`badge ${s.staff_private ? "g" : "n"}`}>{s.staff_private ? "Can see" : "Hidden"}</span>{" "}
                  {me.role === "owner" && <form action={setStaffPrivate} style={{ display: "inline" }}><input type="hidden" name="user_id" value={String(s.id)} /><input type="hidden" name="allow" value={s.staff_private ? "no" : "yes"} />
                    <button className="app-btn sm">{s.staff_private ? "Stop access" : "Allow"}</button></form>}</>}</td></tr>
            ))}</tbody>
          </table>
          <p className="muted" style={{ fontSize: 13.5, marginBottom: 0 }}>Staff salaries, ID documents and the Salary page are hidden from everyone except the owner, until the owner allows them here.</p>
        </div>
      </div>
    </>
  );
}
