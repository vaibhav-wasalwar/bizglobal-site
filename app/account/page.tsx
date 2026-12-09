import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { brand } from "@/lib/content";
import { currentUser } from "@/lib/users";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };
export const dynamic = "force-dynamic";

type Row = Record<string, string | number | Date | null>;
const fmt = (v: Row[string]) => (v instanceof Date ? v.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : String(v ?? ""));

function LogoutButton() {
  return <form action="/api/auth/logout" method="post"><button className="btn btn-ghost">Log out</button></form>;
}

async function TeamHome() {
  const sql = requireSql();
  const [demos, leads, [counts]] = (await Promise.all([
    sql`SELECT * FROM demo_requests ORDER BY created_at DESC LIMIT 25`,
    sql`SELECT * FROM leads ORDER BY created_at DESC LIMIT 25`,
    sql`SELECT (SELECT count(*) FROM businesses)::int AS businesses, (SELECT count(*) FROM users WHERE kind = 'customer')::int AS customers`,
  ])) as [Row[], Row[], Row[]];
  return (
    <>
      <div className="acct-grid" style={{ marginBottom: 32 }}>
        <div className="card"><span className="muted">Businesses</span><div className="amt" style={{ fontSize: "2rem", fontWeight: 800 }}>{fmt(counts.businesses)}</div></div>
        <div className="card"><span className="muted">Customers</span><div style={{ fontSize: "2rem", fontWeight: 800 }}>{fmt(counts.customers)}</div></div>
        <div className="card"><span className="muted">New demo bookings</span><div style={{ fontSize: "2rem", fontWeight: 800 }}>{demos.filter((d) => d.status === "new").length}</div></div>
      </div>
      <h2 style={{ fontSize: "1.4rem" }}>Latest demo bookings</h2>
      <div style={{ overflowX: "auto", marginBottom: 32 }}>
        <table>
          <thead><tr><th>Received</th><th>Business</th><th>Name</th><th>WhatsApp</th><th>Product</th><th>Slot</th></tr></thead>
          <tbody>{demos.map((d) => (
            <tr key={String(d.id)}>
              <td>{fmt(d.created_at)}</td><td>{fmt(d.business_name)}</td><td>{fmt(d.name)}</td>
              <td><a className="link" href={`https://wa.me/${String(d.whatsapp).replace(/\D/g, "")}`}>{fmt(d.whatsapp)}</a></td>
              <td>{fmt(d.product)}</td>
              <td>{d.preferred_date instanceof Date ? d.preferred_date.toISOString().slice(0, 10) : fmt(d.preferred_date)} {fmt(d.preferred_time)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <h2 style={{ fontSize: "1.4rem" }}>Latest call-back requests</h2>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th>Received</th><th>Name</th><th>Phone</th><th>Business</th><th>Message</th></tr></thead>
          <tbody>{leads.map((l) => (
            <tr key={String(l.id)}><td>{fmt(l.created_at)}</td><td>{fmt(l.name)}</td><td>{fmt(l.phone)}</td><td>{fmt(l.business)}</td><td>{fmt(l.message)}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

export default async function Account() {
  const me = await currentUser();
  if (!me) redirect("/login");
  if (me.kind === "business") redirect("/app");
  if (me.kind === "customer") redirect("/me");
  const title =
    me.kind === "team" ? `${brand.name} team`
    : "Your cards and offers";
  const who = me.name || (me.phone ? `+${me.phone}` : me.email) || "";
  return (
    <section style={{ paddingTop: 40 }}>
      <div className="wrap">
        <div className="acct-head">
          <div>
            <span className="pill">{me.kind === "team" ? `Team · ${me.role}` : "Customer"}</span>
            <h1 style={{ fontSize: "2.2rem", margin: "10px 0 4px" }}>{title}</h1>
            <p className="muted" style={{ margin: 0 }}>Signed in as {who}</p>
          </div>
          <div className="btn-row"><Link href="/" className="btn btn-ghost">Website</Link><LogoutButton /></div>
        </div>
        {me.kind === "team" && <TeamHome />}
      </div>
    </section>
  );
}
