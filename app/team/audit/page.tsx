import Link from "next/link";
import { requireSql } from "@/lib/db";
import { fmtDate } from "@/lib/biz";
import { requirePerm } from "@/lib/team";
import { auditRows, CATS, readFilter } from "./query";

export const metadata = { title: "Audit log" };
const PAGE = 50;
const TONE: Record<string, string> = { team: "o", login_as: "b", modules: "o", payments: "g" };

export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ perms }, sp] = await Promise.all([requirePerm("audit"), searchParams]);
  const f = readFilter(sp);
  const page = Math.max(1, Number(sp.page) || 1);
  const [rows, people] = await Promise.all([
    auditRows(f, PAGE + 1, (page - 1) * PAGE),
    requireSql()`SELECT id, name FROM users WHERE kind = 'team' ORDER BY name` as Promise<Record<string, string>[]>,
  ]);
  const more = rows.length > PAGE;
  const q = (o: Record<string, string>) => "/team/audit?" + new URLSearchParams(Object.entries({ ...f, ...o }).filter(([, v]) => v)).toString();

  return (
    <>
      <div className="app-top">
        <div><h1>Audit log</h1><p className="muted" style={{ margin: 0 }}>Who did what, and when. Entries can&apos;t be edited or deleted.</p></div>
        {perms.export === "yes" && <a className="app-btn" href={q({}).replace("/team/audit?", "/team/audit/export?")}>Export CSV</a>}
      </div>
      <div className="chips">
        {CATS.map(([k, label]) => <Link key={k} href={q({ cat: k, page: "" })} className={f.cat === k ? "on" : ""}>{label}</Link>)}
      </div>
      <form className="chips" style={{ alignItems: "center" }}>
        {f.cat && <input type="hidden" name="cat" value={f.cat} />}
        <select name="who" defaultValue={f.who} style={{ width: "auto" }} aria-label="Person">
          <option value="">Anyone</option>
          {people.map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
        </select>
        <select name="days" defaultValue={f.days} style={{ width: "auto" }} aria-label="Period">
          <option value="1">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="365">Last year</option>
        </select>
        <button className="app-btn sm">Show</button>
      </form>
      <div className="app-card" style={{ overflowX: "auto", padding: "8px 18px" }}>
        {rows.length === 0 ? <p className="muted" style={{ padding: "20px 0" }}>Nothing logged for this filter yet.</p> : (
          <table>
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>On</th><th>Details</th></tr></thead>
            <tbody>{rows.slice(0, PAGE).map((r) => (
              <tr key={String(r.id)}>
                <td className="muted" style={{ whiteSpace: "nowrap" }}>{fmtDate(r.created_at)}</td>
                <td style={{ whiteSpace: "nowrap" }}><b>{String(r.actor_name)}</b> <span className="muted" style={{ fontSize: 12.5 }}>{String(r.actor_role)}</span></td>
                <td><span className={`badge ${/blocked|off/i.test(String(r.action)) ? "r" : r.category === "security" ? "g" : TONE[String(r.category)] ?? "n"}`}>{String(r.action)}</span></td>
                <td><b>{String(r.target)}</b></td>
                <td className="muted">{String(r.details)}{r.ip ? <span style={{ fontSize: 12 }}>{r.details ? " · " : ""}IP {String(r.ip)}</span> : null}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {(page > 1 || more) && (
        <p style={{ display: "flex", gap: 16, marginTop: 14 }}>
          {page > 1 && <Link className="u" href={q({ page: String(page - 1) })}>← Newer</Link>}
          {more && <Link className="u" href={q({ page: String(page + 1) })}>Older →</Link>}
        </p>
      )}
    </>
  );
}
