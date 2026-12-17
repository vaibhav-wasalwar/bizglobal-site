import Link from "next/link";
import { requireSql } from "@/lib/db";
import { requireModule } from "@/lib/biz";
import { canSeePrivate } from "@/lib/staff";
import { initials, phoneText, when } from "@/lib/portal-text";
import "../../requests/portal.css";
import StaffList, { type Person } from "./StaffList";

export const metadata = { title: "Staff app" };

export default async function StaffApp() {
  const { me, biz } = await requireModule("staff");
  const priv = await canSeePrivate(me), sql = requireSql();
  const rows = await sql`SELECT s.id, s.name, s.role, s.phone, s.app_off, l.last_seen_at, (l.id IS NOT NULL AND l.pin_hash IS NOT NULL AND l.phone = s.phone) AS using,
        EXISTS (SELECT 1 FROM staff_invites i WHERE i.staff_id = s.id AND i.used_at IS NULL AND i.expires_at > now()) AS invited
      FROM staff s LEFT JOIN staff_logins l ON l.id = s.login_id WHERE s.business_id = ${biz.id} AND s.active ORDER BY s.name`;
  const people: Person[] = rows.map((r) => ({
    id: Number(r.id), name: String(r.name), role: String(r.role || ""), initials: initials(String(r.name)), phone: String(r.phone || ""), phoneText: phoneText(String(r.phone || "")),
    state: r.app_off ? "off" : r.using ? "using" : r.invited ? "invited" : "none", invited: !!r.invited, seen: r.using && r.last_seen_at ? when(r.last_seen_at) : "",
  }));
  return (
    <>
      <div className="app-top"><div><h1>Staff app</h1><p className="muted" style={{ margin: 0 }}>Invite your staff to see their attendance, salary slips and leave on their own phone.</p></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Link className="app-btn" href="/app/staff">Attendance</Link>{me.role === "owner" && <Link className="app-btn" href="/app/staff/portal">Portal settings</Link>}</div></div>
      {people.length === 0 ? <div className="app-card"><p className="muted" style={{ margin: 0 }}>Add your staff under Staff &amp; attendance first.</p></div> : <StaffList people={people} can={priv} business={biz.name} />}
      {!priv && <p className="muted" style={{ marginTop: 14 }}>Only the owner, and people they allow to see salaries and documents, can invite staff or reset a PIN.</p>}
    </>
  );
}
