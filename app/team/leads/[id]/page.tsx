import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { fmtDate, inr } from "@/lib/biz";
import { canEdit, canView, requirePerm, roleLabel } from "@/lib/team";
import { ACTIVITY_KINDS, followUpLabel, LOST_REASONS, SOURCES, sourceLabel, STAGES, stageLabel, stageTone, toLocalInput } from "@/lib/leads";
import { canTouchLead, leadsOwnOnly } from "../data";
import { addActivity, convertLead, moveStage, saveLead } from "../actions";

export const metadata = { title: "Lead" };
type L = Record<string, unknown>;
const KIND_ICON: Record<string, string> = { note: "📝", call: "📞", whatsapp: "💬", meeting: "🤝", stage: "➜", assign: "👤", system: "•" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ me, perms }, { id }] = await Promise.all([requirePerm("leads"), params]);
  const lid = Number(id);
  if (!Number.isInteger(lid) || lid <= 0 || !(await canTouchLead(me, perms, lid))) notFound();
  const sql = requireSql();
  const [[l], acts, team, plans] = await Promise.all([
    sql`SELECT l.*, u.name AS assignee, b.name AS biz_name, d.product AS demo_product, d.format AS demo_format,
               d.preferred_date::text AS demo_date, d.preferred_time AS demo_time
        FROM leads l LEFT JOIN users u ON u.id = l.assigned_to LEFT JOIN businesses b ON b.id = l.business_id
        LEFT JOIN demo_requests d ON d.id = l.demo_id WHERE l.id = ${lid}` as Promise<L[]>,
    sql`SELECT kind, body, actor_name, created_at FROM lead_activities WHERE lead_id = ${lid} ORDER BY created_at DESC LIMIT 100` as Promise<L[]>,
    sql`SELECT id, name, role FROM users WHERE kind = 'team' AND active ORDER BY name` as Promise<L[]>,
    sql`SELECT id, name, price_monthly FROM plans WHERE active ORDER BY sort` as Promise<L[]>,
  ]);
  if (!l) notFound();
  const edit = canEdit(perms, "leads");
  const own = leadsOwnOnly(perms);
  const f = followUpLabel((l.next_follow_up as Date) || null);
  const wa = `https://wa.me/${l.phone}?text=${encodeURIComponent(`Hi ${String(l.name).split(" ")[0]}, this is ${me.name} from BizGlobal.`)}`;
  const stage = String(l.stage);

  return (
    <>
      <div className="app-top">
        <div>
          <p style={{ margin: "0 0 4px" }}><Link href="/team/leads" className="muted">← Leads</Link></p>
          <h1>{String(l.business || l.name)} <span className={`badge ${stageTone(stage)}`} style={{ verticalAlign: "middle" }}>{stageLabel(stage)}</span></h1>
          <p className="muted" style={{ margin: 0 }}>{String(l.name)} · +{String(l.phone)}{l.city ? ` · ${l.city}` : ""} · {sourceLabel(String(l.source))} · added {fmtDate(l.created_at)}</p>
        </div>
        <div className="btn-row">
          <a className="app-btn" href={`tel:+${l.phone}`}>📞 Call</a>
          <a className="app-btn" href={wa} target="_blank" rel="noopener">💬 WhatsApp</a>
        </div>
      </div>

      {edit && (
        <div className="app-card" style={{ marginBottom: 18 }}>
          <div className="row-between" style={{ flexWrap: "wrap" }}>
            <div className="stage-steps">
              {STAGES.filter((s) => s.key !== "lost").map((s) => (
                <form key={s.key} action={async (fd) => { "use server"; await moveStage({}, fd); }}>
                  <input type="hidden" name="id" value={lid} /><input type="hidden" name="stage" value={s.key} />
                  <button className={`stage-step${stage === s.key ? " on" : ""}`} disabled={!!l.business_id || s.key === "won"} title={s.key === "won" ? "Use Convert to business below" : ""}>{s.label}</button>
                </form>
              ))}
            </div>
            {stage !== "lost" && !l.business_id && (
              <ActionForm action={moveStage} submit="Mark lost" resetOnSuccess={false}>
                <input type="hidden" name="id" value={lid} /><input type="hidden" name="stage" value="lost" />
                <select name="lost_reason" defaultValue="" aria-label="Why lost" required>
                  <option value="" disabled>Why lost?</option>
                  {LOST_REASONS.map((r) => <option key={r}>{r}</option>)}
                </select>
              </ActionForm>
            )}
          </div>
          {stage === "lost" && <p className="msg err" style={{ marginTop: 12 }}>Lost: {String(l.lost_reason || "no reason")}. Click a stage above to reopen it.</p>}
        </div>
      )}

      <div className="biz-two">
        <div style={{ display: "grid", gap: 18 }}>
          <div className="app-card">
            <h2>Details</h2>
            {edit ? (
              <ActionForm action={saveLead} submit="Save details" resetOnSuccess={false}>
                <input type="hidden" name="id" value={lid} />
                <label>Contact name<input name="name" required maxLength={120} defaultValue={String(l.name)} /></label>
                <label>Phone / WhatsApp<input name="phone" required defaultValue={`+${l.phone}`} /></label>
                <label>Business name<input name="business" maxLength={160} defaultValue={String(l.business || "")} /></label>
                <label>City<input name="city" maxLength={80} defaultValue={String(l.city || "")} /></label>
                <label>Email<input name="email" type="email" defaultValue={String(l.email || "")} /></label>
                <label>Source<select name="source" defaultValue={String(l.source)}>{SOURCES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}{!SOURCES.some(([k]) => k === l.source) && <option value={String(l.source)}>{String(l.source)}</option>}</select></label>
                <label>Interested in plan
                  <select name="plan_id" defaultValue={String(l.plan_id ?? "")}>
                    <option value="">Not decided</option>
                    {plans.map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.name)} · ₹{String(p.price_monthly)}/month</option>)}
                  </select>
                </label>
                <label>Expected value (₹ per month)<input name="value" type="number" min={0} defaultValue={Number(l.value) || ""} /></label>
                {!own ? (
                  <label>Assigned to
                    <select name="assigned_to" defaultValue={String(l.assigned_to ?? "")}>
                      <option value="">Unassigned</option>
                      {team.map((t) => <option key={String(t.id)} value={String(t.id)}>{String(t.name)} · {roleLabel(String(t.role))}</option>)}
                    </select>
                  </label>
                ) : <input type="hidden" name="assigned_to" value={String(l.assigned_to ?? "")} />}
                <label>Next follow-up<input type="datetime-local" name="next_follow_up" defaultValue={toLocalInput((l.next_follow_up as Date) || null)} /></label>
                <label>Notes<textarea name="message" rows={3} maxLength={2000} defaultValue={String(l.message || "")} /></label>
              </ActionForm>
            ) : (
              <table><tbody>
                <tr><td>Assigned to</td><td>{String(l.assignee ?? "Unassigned")}</td></tr>
                <tr><td>Next follow-up</td><td>{f.text || "–"}</td></tr>
                <tr><td>Value</td><td>{Number(l.value) ? `${inr(Number(l.value))}/month` : "–"}</td></tr>
                <tr><td>Notes</td><td>{String(l.message || "–")}</td></tr>
              </tbody></table>
            )}
          </div>
          {l.demo_id ? (
            <div className="app-card">
              <h2>Demo booking</h2>
              <p style={{ margin: 0 }}><b>{String(l.demo_product)}</b> · {String(l.demo_format)}<br /><span className="muted">{String(l.demo_date)} at {String(l.demo_time)}</span></p>
            </div>
          ) : null}
        </div>

        <div style={{ display: "grid", gap: 18 }}>
          <div className="app-card">
            {l.business_id ? (
              <>
                <h2>Won 🎉</h2>
                <p style={{ margin: 0 }}>This lead is now the business <b>{String(l.biz_name)}</b>.{" "}
                  {canView(perms, "businesses") && <Link className="u" href={`/team/businesses/${l.business_id}`}>Open the business</Link>}</p>
              </>
            ) : edit && stage !== "lost" ? (
              <>
                <h2>Convert to business</h2>
                <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>When they say yes: creates the business on a 14-day trial with the chosen plan, an owner login on +{String(l.phone)}{l.email ? ` and ${l.email}` : ""}, and marks the lead Won. You become the account manager unless the lead is assigned to someone else. Copy the login details shown after you click: the password is shown only once.</p>
                <ActionForm action={convertLead} submit="Create business & mark Won" resetOnSuccess={false} busyText="Creating…">
                  <input type="hidden" name="id" value={lid} />
                  <label>Business name<input name="business_name" required maxLength={160} defaultValue={String(l.business || "")} /></label>
                </ActionForm>
              </>
            ) : (
              <><h2>Next follow-up</h2><p style={{ margin: 0, color: f.late ? "#e5484d" : undefined }}>{f.text || "None set"}</p></>
            )}
          </div>

          <div className="app-card">
            <h2>Activity</h2>
            {edit && !l.business_id && (
              <ActionForm action={addActivity} submit="Log it">
                <input type="hidden" name="id" value={lid} />
                <div className="chips" style={{ margin: 0 }}>
                  {ACTIVITY_KINDS.map(([k, t], i) => <label key={k} className="pill-radio"><input type="radio" name="kind" value={k} defaultChecked={i === 1} /> {t}</label>)}
                </div>
                <textarea name="body" rows={2} maxLength={2000} placeholder="What happened? e.g. Called, wants a demo on Saturday, uses paper bills now" required />
                <label>Next follow-up (optional)<input type="datetime-local" name="next_follow_up" /></label>
              </ActionForm>
            )}
            {acts.length === 0 ? <p className="muted">Nothing logged yet.</p> : (
              <ul className="lead-timeline">
                {acts.map((a, i) => (
                  <li key={i}>
                    <span className="ic">{KIND_ICON[String(a.kind)] ?? "•"}</span>
                    <div><b>{String(a.actor_name || "Website")}</b> <span className="muted" style={{ fontSize: 13 }}>{fmtDate(a.created_at)}</span><br />{String(a.body)}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
