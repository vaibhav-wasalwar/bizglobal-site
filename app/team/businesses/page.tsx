import Link from "next/link";
import { requireSql } from "@/lib/db";
import { requirePerm } from "@/lib/team";
import { BIZ_MODULES } from "@/lib/modules";
import { ago } from "@/lib/monitor";
import { ownOnly, STATUSES, statusLabel, statusTone } from "./data";

export const metadata = { title: "Businesses" };

export default async function Businesses({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ me, perms }, sp] = await Promise.all([requirePerm("businesses"), searchParams]);
  const st = sp.status ?? "", q = (sp.q ?? "").trim();
  const mine = ownOnly(perms) ? me.id ?? -1 : null;
  const rows = (await requireSql()`
    SELECT b.id, b.name, b.city, b.phone, b.status, b.created_at, b.trial_ends_on::text AS trial_ends_on,
           p.name AS plan, am.name AS manager,
           o.name AS owner, o.email AS owner_email, o.phone AS owner_phone, o.last_login_at,
           (SELECT count(*) FROM business_modules m WHERE m.business_id = b.id AND NOT m.enabled)::int AS off
    FROM businesses b
    LEFT JOIN plans p ON p.id = b.plan_id
    LEFT JOIN users am ON am.id = b.account_manager_id
    LEFT JOIN LATERAL (SELECT name, email, phone, last_login_at FROM users WHERE business_id = b.id AND kind = 'business'
                       ORDER BY role = 'owner' DESC, id LIMIT 1) o ON true
    WHERE (${mine}::bigint IS NULL OR b.account_manager_id = ${mine} OR b.sold_by = ${mine})
      AND (${q} = '' OR b.name ILIKE ${"%" + q + "%"} OR b.city ILIKE ${"%" + q + "%"} OR b.phone LIKE ${"%" + q.replace(/\D/g, "") + "%"} AND ${q.replace(/\D/g, "")} <> '')
    ORDER BY b.created_at DESC`) as Record<string, unknown>[];
  const count: Record<string, number> = { "": rows.length };
  rows.forEach((r) => { count[String(r.status)] = (count[String(r.status)] ?? 0) + 1; });
  const shown = rows.filter((r) => !st || r.status === st);
  const link = (o: Record<string, string>) => "/team/businesses?" + new URLSearchParams(Object.entries({ status: st, q, ...o }).filter(([, v]) => v)).toString();
  const total = BIZ_MODULES.length;

  return (
    <>
      <div className="app-top">
        <div><h1>Businesses</h1><p className="muted" style={{ margin: 0 }}>{mine ? "Businesses you manage or sold" : "Every business on BizGlobal"}: status, plan, who looks after them, and which modules they have.</p></div>
      </div>
      <div className="chips">
        <Link href={link({ status: "" })} className={!st ? "on" : ""}>All ({count[""]})</Link>
        {STATUSES.map(([k, label]) => <Link key={k} href={link({ status: k })} className={st === k ? "on" : ""}>{label} ({count[k] ?? 0})</Link>)}
      </div>
      <form className="mon-tools">
        {st && <input type="hidden" name="status" value={st} />}
        <div style={{ display: "flex", gap: 8 }}>
          <input name="q" defaultValue={q} placeholder="Search name, city or phone" aria-label="Search" />
          <button className="app-btn sm">Search</button>
        </div>
        <span className="muted" style={{ fontSize: 14 }}>{shown.length} of {rows.length} businesses</span>
      </form>
      <div className="app-card mon-scroll" style={{ padding: "8px 18px" }}>
        {shown.length === 0 ? <p className="muted" style={{ padding: "20px 0" }}>No businesses match.</p> : (
          <table className="mon-table">
            <thead><tr><th>Business</th><th>Status</th><th>Plan</th><th>Modules on</th><th>Owner</th><th>Owner last sign-in</th><th>Account manager</th><th>Joined</th></tr></thead>
            <tbody>{shown.map((r) => (
              <tr key={String(r.id)}>
                <td><Link href={`/team/businesses/${r.id}`}><b>{String(r.name)}</b></Link><br /><span className="muted" style={{ fontSize: 13 }}>{String(r.city || "No city")}</span></td>
                <td><span className={`badge ${statusTone(String(r.status))}`}>{statusLabel(String(r.status))}</span>{r.status === "trial" && r.trial_ends_on ? <div className="muted" style={{ fontSize: 12.5 }}>ends {String(r.trial_ends_on)}</div> : null}</td>
                <td>{r.plan ? String(r.plan) : <span className="muted">Not set</span>}</td>
                <td>{total - Number(r.off)}/{total}</td>
                <td>{r.owner ? <><b>{String(r.owner)}</b><br /><span className="muted" style={{ fontSize: 13 }}>{String(r.owner_email || (r.owner_phone ? `+${r.owner_phone}` : ""))}</span></> : <span className="muted">No login</span>}</td>
                <td className="muted">{ago((r.last_login_at as Date) || null)}</td>
                <td>{r.manager ? String(r.manager) : <span className="muted">Unassigned</span>}</td>
                <td className="muted">{(r.created_at as Date).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
