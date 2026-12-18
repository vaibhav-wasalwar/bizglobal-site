import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSql } from "@/lib/db";
import { COOKIE, verifySession } from "@/lib/auth";
import { AddTeamMember, ToggleActive } from "@/components/AdminTeam";
import { roleLabel } from "@/lib/team-roles";

export const metadata: Metadata = { title: "Super admin", robots: { index: false } };
export const dynamic = "force-dynamic";

type Row = Record<string, string | number | boolean | Date | null>;
const fmt = (v: Row[string]) => (v instanceof Date ? v.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : String(v ?? ""));

const VIEWS = [
  ["bookings", "Demo bookings & leads"],
  ["businesses", "Businesses"],
  ["customers", "Customers"],
  ["team", "Team logins"],
] as const;

export default async function Admin({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  // Checked here too, not only in proxy.ts, so the data stays closed even if the proxy is ever skipped.
  if (!(await verifySession((await cookies()).get(COOKIE)?.value))) redirect("/admin/login");
  const { view = "bookings" } = await searchParams;
  const sql = getSql();
  if (!sql) return <section className="wrap"><h1>Admin</h1><p>Set DATABASE_URL to see data.</p></section>;

  return (
    <section style={{ paddingTop: 40 }}>
      <div className="wrap">
        <div className="acct-head">
          <div>
            <span className="pill">Super admin</span>
            <h1 style={{ fontSize: "2.2rem", margin: "10px 0 0" }}>Admin panel</h1>
          </div>
          <form action="/api/logout" method="post"><button className="btn btn-ghost">Log out</button></form>
        </div>
        <nav className="admin-nav">
          {VIEWS.map(([k, label]) => (
            <Link key={k} href={`/admin?view=${k}`} style={view === k ? { background: "var(--ink)", color: "#fff", borderColor: "var(--ink)" } : undefined}>{label}</Link>
          ))}
        </nav>
        {view === "bookings" && <Bookings />}
        {view === "businesses" && <Businesses />}
        {view === "customers" && <Customers />}
        {view === "team" && <Team />}
      </div>
    </section>
  );
}

async function Bookings() {
  const sql = getSql()!;
  const [demos, leads] = (await Promise.all([
    sql`SELECT * FROM demo_requests ORDER BY created_at DESC LIMIT 200`,
    sql`SELECT * FROM leads ORDER BY created_at DESC LIMIT 200`,
  ])) as [Row[], Row[]];
  return (
    <>
      <h2 style={{ fontSize: "1.5rem" }}>Demo bookings ({demos.length})</h2>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>Received</th><th>Business</th><th>Name</th><th>WhatsApp</th><th>City</th><th>Product</th><th>Slot</th><th>Format</th></tr></thead>
          <tbody>{demos.map((d) => (
            <tr key={String(d.id)}>
              <td>{fmt(d.created_at)}</td><td>{fmt(d.business_name)}</td><td>{fmt(d.name)}</td>
              <td><a className="link" href={`https://wa.me/${String(d.whatsapp).replace(/\D/g, "")}`}>{fmt(d.whatsapp)}</a></td>
              <td>{fmt(d.city)}</td><td>{fmt(d.product)}</td>
              <td>{d.preferred_date instanceof Date ? d.preferred_date.toISOString().slice(0, 10) : fmt(d.preferred_date)} {fmt(d.preferred_time)}</td>
              <td>{fmt(d.format)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <h2 style={{ fontSize: "1.5rem", marginTop: 48 }}>Call-back requests ({leads.length})</h2>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>Received</th><th>Name</th><th>Phone</th><th>Business</th><th>Message</th><th>Source</th></tr></thead>
          <tbody>{leads.map((l) => (
            <tr key={String(l.id)}>
              <td>{fmt(l.created_at)}</td><td>{fmt(l.name)}</td><td>{fmt(l.phone)}</td>
              <td>{fmt(l.business)}</td><td>{fmt(l.message)}</td><td>{fmt(l.source)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

async function Businesses() {
  const sql = getSql()!;
  const rows = (await sql`
    SELECT b.id, b.name, b.city, b.phone, b.created_at,
           (SELECT u.email FROM users u WHERE u.business_id = b.id AND u.role = 'owner' ORDER BY u.id LIMIT 1) AS owner_email,
           (SELECT count(*) FROM users u WHERE u.business_id = b.id)::int AS people
    FROM businesses b ORDER BY b.created_at DESC LIMIT 500`) as Row[];
  return (
    <div style={{ overflowX: "auto" }}>
      <table>
        <thead><tr><th>Registered</th><th>Business</th><th>City</th><th>Phone</th><th>Owner email</th><th>Logins</th></tr></thead>
        <tbody>{rows.map((b) => (
          <tr key={String(b.id)}><td>{fmt(b.created_at)}</td><td><b>{fmt(b.name)}</b></td><td>{fmt(b.city)}</td><td>{fmt(b.phone)}</td><td>{fmt(b.owner_email)}</td><td>{fmt(b.people)}</td></tr>
        ))}</tbody>
      </table>
      {rows.length === 0 && <p className="muted">No businesses have registered yet.</p>}
    </div>
  );
}

async function Customers() {
  const sql = getSql()!;
  const rows = (await sql`SELECT id, phone, name, created_at, last_login_at FROM users WHERE kind = 'customer' ORDER BY created_at DESC LIMIT 500`) as Row[];
  return (
    <div style={{ overflowX: "auto" }}>
      <table>
        <thead><tr><th>Joined</th><th>Mobile</th><th>Name</th><th>Last sign-in</th></tr></thead>
        <tbody>{rows.map((c) => (
          <tr key={String(c.id)}><td>{fmt(c.created_at)}</td><td>+{fmt(c.phone)}</td><td>{fmt(c.name)}</td><td>{fmt(c.last_login_at)}</td></tr>
        ))}</tbody>
      </table>
      {rows.length === 0 && <p className="muted">No customers have signed in yet.</p>}
    </div>
  );
}

async function Team() {
  const sql = getSql()!;
  const rows = (await sql`SELECT id, name, email, phone, role, active, last_login_at FROM users WHERE kind = 'team' ORDER BY id`) as Row[];
  return (
    <div className="acct-grid" style={{ alignItems: "start" }}>
      <div className="card">
        <h3>Add a team login</h3>
        <p className="muted" style={{ fontSize: 14.5 }}>Team members sign in on the normal login page under the team tab. Roles, permissions and the audit log are in the <Link className="link" href="/team/members">team workspace</Link> (you can open it with this admin login).</p>
        <AddTeamMember managers={rows.filter((t) => t.role === "manager" && t.active).map((t) => ({ id: Number(t.id), name: String(t.name || t.email) }))} />
      </div>
      <div className="card" style={{ overflowX: "auto" }}>
        <h3>Team logins ({rows.length})</h3>
        <table>
          <thead><tr><th>Name</th><th>Role</th><th>Last sign-in</th><th></th></tr></thead>
          <tbody>{rows.map((t) => (
            <tr key={String(t.id)} style={t.active ? undefined : { opacity: 0.5 }}>
              <td><b>{fmt(t.name)}</b><br /><span className="muted" style={{ fontSize: 13 }}>{fmt(t.email)}</span></td>
              <td><span className="pill">{roleLabel(String(t.role))}</span></td>
              <td>{fmt(t.last_login_at)}</td>
              <td><ToggleActive id={Number(t.id)} active={!!t.active} /></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
