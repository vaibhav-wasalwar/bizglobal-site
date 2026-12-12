import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { inr } from "@/lib/biz";
import { canEdit, requirePerm, roleLabel } from "@/lib/team";
import { followUpLabel, SOURCES, sourceLabel, STAGES, stageLabel, stageTone } from "@/lib/leads";
import { leadsOwnOnly } from "./data";
import { createLead } from "./actions";

export const metadata = { title: "Leads" };
type L = Record<string, unknown>;

export default async function Leads({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ me, perms }, sp] = await Promise.all([requirePerm("leads"), searchParams]);
  const own = leadsOwnOnly(perms);
  const view = sp.view === "list" ? "list" : "board";
  const who = own ? String(me.id ?? -1) : sp.who ?? "";          // "", "me", "none" or a member id
  const q = (sp.q ?? "").trim();
  const src = sp.src ?? "";
  const whoId = who === "me" ? me.id ?? -1 : /^\d+$/.test(who) ? Number(who) : null;
  const sql = requireSql();
  const [rows, team] = await Promise.all([
    sql`SELECT l.id, l.name, l.phone, l.business, l.city, l.source, l.stage, l.value, l.next_follow_up, l.created_at, l.updated_at,
               u.name AS assignee, p.name AS plan
        FROM leads l LEFT JOIN users u ON u.id = l.assigned_to LEFT JOIN plans p ON p.id = l.plan_id
        WHERE (${whoId}::bigint IS NULL OR l.assigned_to = ${whoId})
          AND (${who} <> 'none' OR l.assigned_to IS NULL)
          AND (${src} = '' OR l.source = ${src})
          AND (${q} = '' OR l.name ILIKE ${"%" + q + "%"} OR l.business ILIKE ${"%" + q + "%"} OR l.city ILIKE ${"%" + q + "%"}
               OR (${q.replace(/\D/g, "")} <> '' AND l.phone LIKE ${"%" + q.replace(/\D/g, "") + "%"}))
          AND (l.stage NOT IN ('won', 'lost') OR l.updated_at > now() - interval '30 days')
        ORDER BY l.next_follow_up ASC NULLS LAST, l.created_at DESC
        LIMIT 500` as Promise<L[]>,
    sql`SELECT id, name, role FROM users WHERE kind = 'team' AND active ORDER BY name` as Promise<L[]>,
  ]);
  const by = (k: string) => rows.filter((r) => r.stage === k);
  const due = rows.filter((r) => r.next_follow_up && (r.next_follow_up as Date).getTime() < Date.now() + 86400e3 && !["won", "lost"].includes(String(r.stage))).length;
  const pipe = rows.filter((r) => ["new", "contacted", "demo", "proposal"].includes(String(r.stage))).reduce((a, r) => a + Number(r.value || 0), 0);
  const link = (o: Record<string, string>) => "/team/leads?" + new URLSearchParams(Object.entries({ view, who: own ? "" : who, q, src, ...o }).filter(([, v]) => v)).toString();

  return (
    <>
      <div className="app-top">
        <div><h1>Leads</h1><p className="muted" style={{ margin: 0 }}>{own ? "Leads assigned to you" : "Every lead"} from the website, demo bookings and the field. Won and lost leads stay here for 30 days.</p></div>
        {canEdit(perms, "leads") && <a href="#new-lead" className="app-btn pri">＋ Add lead</a>}
      </div>

      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Open leads</div><div className="v">{rows.length - by("won").length - by("lost").length}</div><div className="s">{by("new").length} new, not contacted</div></div>
        <div className="app-card stat"><div className="k">Follow-ups due (24 h)</div><div className="v">{due}</div><div className="s">including overdue</div></div>
        <div className="app-card stat"><div className="k">Pipeline value</div><div className="v">{inr(pipe)}</div><div className="s">expected per month</div></div>
        <div className="app-card stat"><div className="k">Won · 30 days</div><div className="v">{by("won").length}</div><div className="s">{by("lost").length} lost</div></div>
      </div>

      <div className="mon-tools">
        <div className="chips" style={{ margin: 0 }}>
          <Link href={link({ view: "board" })} className={view === "board" ? "on" : ""}>Board</Link>
          <Link href={link({ view: "list" })} className={view === "list" ? "on" : ""}>List</Link>
        </div>
        <form style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input type="hidden" name="view" value={view} />
          <input name="q" defaultValue={q} placeholder="Search name, business, city, phone" aria-label="Search" />
          {!own && (
            <select name="who" defaultValue={who} style={{ width: "auto" }} aria-label="Assigned to">
              <option value="">Everyone</option><option value="me">Mine</option><option value="none">Unassigned</option>
              {team.map((t) => <option key={String(t.id)} value={String(t.id)}>{String(t.name)}</option>)}
            </select>
          )}
          <select name="src" defaultValue={src} style={{ width: "auto" }} aria-label="Source">
            <option value="">All sources</option>
            {SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button className="app-btn sm">Show</button>
        </form>
      </div>

      {view === "board" ? (
        <div className="lead-board">
          {STAGES.map((s) => {
            const list = by(s.key);
            return (
              <div key={s.key} className="lead-col">
                <div className="lead-col-h"><span className={`badge ${s.tone}`}>{s.label}</span><span className="muted">{list.length}{list.length ? ` · ${inr(list.reduce((a, r) => a + Number(r.value || 0), 0))}` : ""}</span></div>
                {list.length === 0 && <p className="muted" style={{ fontSize: 13.5, textAlign: "center", padding: "14px 0" }}>Empty</p>}
                {list.map((r) => {
                  const f = followUpLabel((r.next_follow_up as Date) || null);
                  return (
                    <Link key={String(r.id)} href={`/team/leads/${r.id}`} className="lead-card">
                      <b>{String(r.business || r.name)}</b>
                      <span className="muted">{String(r.business ? r.name : `+${r.phone}`)}{r.city ? ` · ${r.city}` : ""}</span>
                      <span className="lead-meta">
                        <span>{sourceLabel(String(r.source))}</span>
                        {f.text && <span className={f.late ? "late" : ""}>⏰ {f.text}</span>}
                      </span>
                      <span className="lead-meta"><span>{r.assignee ? String(r.assignee) : "Unassigned"}</span>{Number(r.value) > 0 && <span>{inr(Number(r.value))}/mo</span>}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="app-card mon-scroll" style={{ padding: "8px 18px" }}>
          {rows.length === 0 ? <p className="muted" style={{ padding: "20px 0" }}>No leads match.</p> : (
            <table className="mon-table">
              <thead><tr><th>Lead</th><th>Stage</th><th>Next follow-up</th><th>Assigned to</th><th>Source</th><th>Plan</th><th className="num">Value / month</th><th>Added</th></tr></thead>
              <tbody>{rows.map((r) => {
                const f = followUpLabel((r.next_follow_up as Date) || null);
                return (
                  <tr key={String(r.id)}>
                    <td><Link href={`/team/leads/${r.id}`}><b>{String(r.business || r.name)}</b></Link><br /><span className="muted" style={{ fontSize: 13 }}>{String(r.name)} · +{String(r.phone)}{r.city ? ` · ${r.city}` : ""}</span></td>
                    <td><span className={`badge ${stageTone(String(r.stage))}`}>{stageLabel(String(r.stage))}</span></td>
                    <td style={{ color: f.late ? "#e5484d" : undefined }}>{f.text || <span className="muted">–</span>}</td>
                    <td>{r.assignee ? String(r.assignee) : <span className="muted">Unassigned</span>}</td>
                    <td className="muted">{sourceLabel(String(r.source))}</td>
                    <td>{r.plan ? String(r.plan) : <span className="muted">–</span>}</td>
                    <td className="num">{Number(r.value) ? inr(Number(r.value)) : <span className="muted">–</span>}</td>
                    <td className="muted">{(r.created_at as Date).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          )}
        </div>
      )}

      {canEdit(perms, "leads") && (
        <div className="app-card" id="new-lead" style={{ marginTop: 18, maxWidth: 760 }}>
          <h2>Add a lead</h2>
          <ActionForm action={createLead} submit="Add lead">
            <div className="row">
              <label>Contact name<input name="name" required maxLength={120} /></label>
              <label>Phone / WhatsApp<input name="phone" required inputMode="tel" placeholder="98xxxxxxxx" /></label>
              <label>Business name<input name="business" maxLength={160} /></label>
              <label>City<input name="city" maxLength={80} /></label>
              <label>Email (optional)<input name="email" type="email" /></label>
              <label>Source
                <select name="source" defaultValue="call">{SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </label>
              {!own && (
                <label>Assign to
                  <select name="assigned_to" defaultValue={String(me.id ?? "")}>
                    <option value="">Unassigned</option>
                    {team.map((t) => <option key={String(t.id)} value={String(t.id)}>{String(t.name)} · {roleLabel(String(t.role))}</option>)}
                  </select>
                </label>
              )}
              <label>First follow-up<input type="datetime-local" name="next_follow_up" /></label>
            </div>
            <label>Notes<textarea name="message" rows={2} maxLength={2000} placeholder="What they need, current software, best time to call…" /></label>
          </ActionForm>
        </div>
      )}
    </>
  );
}
