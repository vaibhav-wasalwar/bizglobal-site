import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { brand } from "@/lib/content";
import { currentUser } from "@/lib/users";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };
export const dynamic = "force-dynamic";


function LogoutButton() {
  return <form action="/api/auth/logout" method="post"><button className="btn btn-ghost">Log out</button></form>;
}

export default async function Account() {
  const me = await currentUser();
  if (!me) redirect("/login");
  if (me.kind === "business") redirect("/app");
  if (me.kind === "customer") redirect("/me");
  if (me.kind === "team") redirect("/team");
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
      </div>
    </section>
  );
}
