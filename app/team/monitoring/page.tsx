import Link from "next/link";
import { inr } from "@/lib/biz";
import { requirePerm, seesAll } from "@/lib/team";
import { ago, businessMetrics, HEALTH_LABEL, HEALTH_ORDER, HEALTH_TONE, type BizRow } from "@/lib/monitor";

export const metadata = { title: "Data monitoring" };

const FILTERS = [
  ["", "All"], ["attention", "Needs attention"], ["risk", "At risk"], ["watch", "Watch"], ["healthy", "Healthy"], ["new", "New"],
] as const;
const SORTS = [["health", "Health"], ["active", "Last active"], ["bills", "Bills · 7 days"], ["revenue", "Revenue · 30 days"], ["name", "Name"]] as const;

function sorter(s: string) {
  return (a: BizRow, b: BizRow) =>
    s === "name" ? a.name.localeCompare(b.name)
    : s === "bills" ? b.bills_7 - a.bills_7
    : s === "revenue" ? b.revenue_30 - a.revenue_30
    : s === "active" ? (b.last_active?.getTime() ?? 0) - (a.last_active?.getTime() ?? 0)
    : HEALTH_ORDER[a.health] - HEALTH_ORDER[b.health] || b.revenue_30 - a.revenue_30;
}

function Trend({ now, before }: { now: number; before: number }) {
  if (before < 3) return null;
  const pct = Math.round(((now - before) / before) * 100);
  if (Math.abs(pct) < 10) return null;
  return <span className={`mon-trend ${pct > 0 ? "up" : "down"}`}>{pct > 0 ? "▲" : "▼"} {Math.abs(pct)}%</span>;
}

export default async function Monitoring({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ me, perms }, sp] = await Promise.all([requirePerm("dashboard"), searchParams]);
  const mineOnly = !seesAll(perms, "dashboard");
  const h = sp.h ?? "", q = (sp.q ?? "").trim().toLowerCase(), sort = sp.sort ?? "health";
  const all = await businessMetrics(mineOnly ? me.id ?? -1 : null);
  const count: Record<string, number> = { "": all.length, attention: 0, risk: 0, watch: 0, healthy: 0, new: 0 };
  all.forEach((b) => { count[b.health]++; if (b.health === "risk" || b.health === "watch") count.attention++; });
  const rows = all
    .filter((b) => !h || (h === "attention" ? b.health === "risk" || b.health === "watch" : b.health === h))
    .filter((b) => !q || `${b.name} ${b.city} ${b.phone}`.toLowerCase().includes(q))
    .sort(sorter(sort));
  const link = (o: Record<string, string>) => "/team/monitoring?" + new URLSearchParams(Object.entries({ h, q: sp.q ?? "", sort, ...o }).filter(([, v]) => v)).toString();

  return (
    <>
      <div className="app-top">
        <div><h1>Data monitoring</h1><p className="muted" style={{ margin: 0 }}>{mineOnly ? "The businesses you manage or sold" : "Every business"}, how much they use BizGlobal, and who needs a call. Live numbers, India time.</p></div>
      </div>
      <div className="chips">
        {FILTERS.map(([k, label]) => <Link key={k} href={link({ h: k })} className={h === k ? "on" : ""}>{label} ({count[k]})</Link>)}
      </div>
      <form className="mon-tools">
        {h && <input type="hidden" name="h" value={h} />}
        <div style={{ display: "flex", gap: 8 }}>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search name, city or phone" aria-label="Search" />
          <select name="sort" defaultValue={sort} style={{ width: "auto" }} aria-label="Sort by">
            {SORTS.map(([k, label]) => <option key={k} value={k}>Sort: {label}</option>)}
          </select>
          <button className="app-btn sm">Show</button>
        </div>
        <span className="muted" style={{ fontSize: 14 }}>{rows.length} of {all.length} businesses</span>
      </form>
      <div className="app-card mon-scroll" style={{ padding: "8px 18px" }}>
        {rows.length === 0 ? <p className="muted" style={{ padding: "20px 0" }}>No businesses match this filter.</p> : (
          <table className="mon-table">
            <thead><tr>
              <th>Business</th><th>Health</th><th>Alerts</th><th>Last active</th>
              <th className="num">Bills today</th><th className="num">Bills · 7 days</th><th className="num">Bills · 30 days</th>
              <th className="num">Revenue · 30 days</th><th className="num">Customers</th>
            </tr></thead>
            <tbody>{rows.map((b) => (
              <tr key={b.id}>
                <td><Link href={`/team/monitoring/${b.id}`}><b>{b.name}</b></Link><br /><span className="muted" style={{ fontSize: 13 }}>{b.city || "No city"}</span></td>
                <td><span className={`badge ${HEALTH_TONE[b.health]}`}>{HEALTH_LABEL[b.health]}</span></td>
                <td className="al">{b.alerts.length ? b.alerts.map((a, i) => <div key={i} style={{ color: a.tone === "r" ? "#e5484d" : a.tone === "o" ? "#f08a24" : undefined }}>{a.text}</div>) : <span className="muted">None</span>}</td>
                <td className="muted">{ago(b.last_active)}</td>
                <td className="num">{b.bills_today}</td>
                <td className="num">{b.bills_7}<Trend now={b.bills_7} before={b.bills_prev7} /></td>
                <td className="num">{b.bills_30}</td>
                <td className="num">{inr(Math.round(b.revenue_30))}</td>
                <td className="num">{b.customers}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <p className="muted" style={{ fontSize: 13.5, marginTop: 12 }}>
        Rules: <b>At risk</b> = no bills for over 7 days (after billing before), owner away 21+ days, 3+ WhatsApp failures today, or signed up 2+ weeks ago and still not using it.
        {" "}<b>Watch</b> = no bills for 3–7 days, bills down by half vs last week, owner away 7+ days, 2+ unhandled low ratings this week.
      </p>
    </>
  );
}
