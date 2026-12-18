import Link from "next/link";
import { requireSql } from "@/lib/db";
import { fmtDate, requireOwner } from "@/lib/biz";
import { ACCESS, canOpen, readAccess } from "@/lib/access";

export const metadata = { title: "Team & access" };
type R = Record<string, string | number | boolean | Date | null>;

export default async function Team({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const [{ me, biz }, { saved }] = await Promise.all([requireOwner("team"), searchParams]);
  const sql = requireSql();
  const [people, [staff]] = await Promise.all([
    sql`SELECT id, name, email, role, active, staff_private, last_login_at, (SELECT jsonb_object_agg(module, level) FROM user_modules WHERE user_id = users.id) AS levels
        FROM users WHERE business_id = ${biz.id} AND kind = 'business' ORDER BY role = 'owner' DESC, active DESC, id`,
    sql`SELECT count(*)::int AS n FROM staff WHERE business_id = ${biz.id} AND active`,
  ]) as [R[], R[]];
  const opens = (p: R) => {
    const n = ACCESS.filter((a) => !a.onOff && canOpen({ role: String(p.role), access: readAccess(p.levels, p.staff_private) }, biz.off_modules, a.key)).length;
    return `${n} ${n === 1 ? "module" : "modules"}`;
  };
  const done = people.find((p) => String(p.id) === saved && p.role !== "owner");
  return (
    <>
      <div className="app-top"><div><h1>Team &amp; access</h1><p className="muted" style={{ margin: 0 }}>People who can sign in to {biz.name}. Only you can see this page.</p></div>
        <div className="btn-row" style={{ gap: 10 }}><Link className="app-btn" href="/app/staff">+ Add staff</Link><Link className="app-btn pri" href="/app/team/new">+ Add store manager</Link></div></div>
      {done && <div className="msg ok" style={{ marginBottom: 16 }}>Saved. {String(done.name)} {done.active ? "signs in on the normal login page, under Business, with their email and password." : "can't sign in now."}</div>}
      <div className="app-card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>Name</th><th>Role</th><th>Can open</th><th>Last sign-in</th><th></th></tr></thead>
          <tbody>{people.map((p) => {
            const owner = p.role === "owner";
            return (
              <tr key={String(p.id)}>
                <td><b>{String(p.name || "No name")}{String(p.id) === String(me.id) && " (you)"}</b><br /><span className="muted" style={{ fontSize: 13 }}>{String(p.email)}</span></td>
                <td><span className={`badge ${owner ? "o" : p.active ? "b" : "r"}`} style={{ whiteSpace: "nowrap" }}>{owner ? "Owner" : p.active ? "Store manager" : "Switched off"}</span></td>
                <td>{owner ? "Everything" : p.active ? opens(p) : "Cannot sign in"}</td>
                <td>{p.last_login_at ? fmtDate(p.last_login_at) : "Not yet"}</td>
                <td>{!owner && <Link className="app-btn sm" href={`/app/team/${p.id}`}>Change access</Link>}</td>
              </tr>
            );
          })}</tbody>
        </table>
        {people.length === 1 && <p className="muted" style={{ marginBottom: 0 }}>Only you can sign in now. Add a store manager to let someone run the store when you are away.</p>}
      </div>
      <div className="app-card" style={{ marginTop: 18 }}>
        <h2>Staff</h2>
        <p className="muted" style={{ margin: 0 }}>{Number(staff.n) === 0 ? "No staff added yet." : `${staff.n} staff on your list.`} They use the staff app with their mobile number and PIN. You and your store managers can add staff. <Link className="u" href="/app/staff">Open staff list</Link></p>
      </div>
    </>
  );
}
