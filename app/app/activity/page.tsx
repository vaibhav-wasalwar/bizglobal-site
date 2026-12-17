import Link from "next/link";
import { requireSql } from "@/lib/db";
import { requireOwner, todayIST } from "@/lib/biz";
import { accessLabel, roleName } from "@/lib/access";

export const metadata = { title: "Activity log" };
type R = Record<string, string | number | Date | null>;
const PAGE = 100;
const LABEL: Record<string, string> = { login: "Login", alerts: "Alerts" };
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Who did what in this business. Only the owner can open it. */
export default async function Activity({ searchParams }: { searchParams: Promise<{ who?: string; day?: string; page?: string }> }) {
  const [{ biz }, sp] = await Promise.all([requireOwner("activity"), searchParams]);
  const who = /^\d{1,15}$/.test(sp.who || "") ? sp.who! : "";
  const on = /^\d{4}-\d{2}-\d{2}$/.test(sp.day || "") && !Number.isNaN(Date.parse(sp.day!)) ? sp.day! : "";
  const page = Math.min(1000, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const sql = requireSql();
  const [people, found] = await Promise.all([
    sql`SELECT id, name, email, role FROM users WHERE business_id = ${biz.id} AND kind = 'business' ORDER BY role = 'owner' DESC, name`,
    sql`SELECT id, user_name, user_role, module, action, to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'FMHH12:MI am') AS time
        FROM business_activity WHERE business_id = ${biz.id} AND (${who}::text = '' OR user_id = nullif(${who}::text, '')::bigint)
          AND (${on}::text = '' OR (created_at AT TIME ZONE 'Asia/Kolkata')::date = nullif(${on}::text, '')::date)
        ORDER BY created_at DESC, id DESC LIMIT ${PAGE + 1} OFFSET ${(page - 1) * PAGE}`,
  ]) as [R[], R[]];
  const rows = found.slice(0, PAGE), days = [...new Set(rows.map((r) => String(r.day)))], today = todayIST();
  const link = (p: number) => `/app/activity?${new URLSearchParams({ ...(who && { who }), ...(on && { day: on }), page: String(p) })}`;
  return (
    <>
      <div className="app-top"><div><h1>Activity log</h1><p className="muted" style={{ margin: 0 }}>What your team did in {biz.name}. Only you can see this page.</p></div>
        <form className="ac-filter" key={`${who}|${on}`}>
          <select name="who" defaultValue={who} aria-label="Person"><option value="">Everyone</option>{people.map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.name || p.email)}</option>)}</select>
          <input type="date" name="day" defaultValue={on} max={today} aria-label="Day" /><button className="app-btn sm">Show</button>
          {(who || on) && <Link className="app-btn sm" href="/app/activity">Clear</Link>}
        </form></div>
      <div className="app-card" style={{ overflowX: "auto" }}>
        {rows.length === 0 ? <p className="muted" style={{ margin: 0 }}>{who || on || page > 1 ? "Nothing here for this choice." : "Nothing yet. Sign-ins and changes by you and your store managers will show here."}</p> : (
          <table className="ac-log">
            <thead><tr><th>Time</th><th>Who</th><th>What they did</th><th>Module</th></tr></thead>
            {days.map((d) => <tbody key={d}>
              <tr className="ac-day"><td colSpan={4}>{d === today ? "Today" : day(d)}</td></tr>
              {rows.filter((r) => r.day === d).map((r) => (
                <tr key={String(r.id)}><td className="muted">{String(r.time)}</td><td><b>{String(r.user_name)}</b> <span className={`badge ${r.user_role === "owner" ? "o" : "b"}`}>{roleName(String(r.user_role))}</span></td>
                  <td>{String(r.action)}</td><td className="muted">{LABEL[String(r.module)] ?? accessLabel(String(r.module))}</td></tr>
              ))}
            </tbody>)}
          </table>
        )}
        {(page > 1 || found.length > PAGE) && <div className="btn-row" style={{ marginTop: 14 }}>{page > 1 && <Link className="app-btn sm" href={link(page - 1)}>Newer</Link>}{found.length > PAGE && <Link className="app-btn sm" href={link(page + 1)}>Older</Link>}</div>}
      </div>
    </>
  );
}
