import Link from "next/link";
import { requireSql } from "@/lib/db";
import { bizId, fmtDate, inr, requireModule } from "@/lib/biz";
import { program } from "@/lib/loyalty";
import Editor from "./Editor";
import Adjust from "./Adjust";

export const metadata = { title: "Loyalty card" };
type R = Record<string, string | number | boolean | Date | null>;

export default async function Loyalty({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  const q = (sp.q || "").slice(0, 60);
  const like = `%${q.replace(/[%_]/g, "")}%`;
  const sql = requireSql();
  const [{ biz }, members, [st], activity] = (await Promise.all([
    requireModule("loyalty"),
    sql`SELECT c.id, c.name, c.phone, c.stamps, c.points, c.rewards, max(v.created_at) AS last_visit
        FROM customers c LEFT JOIN visits v ON v.customer_id = c.id
        WHERE c.business_id = ${id} AND (${q} <> '' OR c.stamps > 0 OR c.points > 0 OR c.rewards > 0)
          AND (${q} = '' OR c.name ILIKE ${like} OR c.phone LIKE ${like})
        GROUP BY c.id ORDER BY c.stamps DESC, c.points DESC, max(v.created_at) DESC NULLS LAST LIMIT 200`,
    sql`SELECT (SELECT count(*) FROM customers WHERE business_id = ${id} AND (stamps > 0 OR points > 0 OR rewards > 0))::int AS members,
               (SELECT coalesce(sum(points), 0) FROM customers WHERE business_id = ${id})::int AS points_out,
               count(*) FILTER (WHERE reward_redeemed)::int AS rewards,
               coalesce(sum(points_redeemed), 0)::int AS pts_used,
               coalesce(sum(stamps_added), 0)::int AS stamps_given,
               coalesce(sum(points_earned), 0)::int AS pts_given,
               count(DISTINCT customer_id) FILTER (WHERE stamps_added > 0 OR points_earned > 0)::int AS active
        FROM visits WHERE business_id = ${id} AND created_at > now() - interval '30 days'`,
    sql`(SELECT v.created_at, c.name, c.phone, v.stamps_added AS stamps, v.points_earned - v.points_redeemed AS points, v.reward_redeemed, v.points_redeemed, '' AS note, 'visit' AS kind
         FROM visits v JOIN customers c ON c.id = v.customer_id
         WHERE v.business_id = ${id} AND (v.stamps_added > 0 OR v.points_earned > 0 OR v.points_redeemed > 0 OR v.reward_redeemed))
        UNION ALL
        (SELECT a.created_at, c.name, c.phone, a.stamps, a.points, false, 0, a.note, 'adjust'
         FROM loyalty_adjustments a JOIN customers c ON c.id = a.customer_id WHERE a.business_id = ${id})
        ORDER BY created_at DESC LIMIT 25`,
  ])) as [Awaited<ReturnType<typeof requireModule>>, R[], R[], R[]];
  const p = program(biz);
  const ready = p.mode === "stamps" ? members.filter((m) => Number(m.stamps) >= p.needed).length : 0;
  const shown = sp.show === "ready" ? members.filter((m) => Number(m.stamps) >= p.needed) : members;
  const unit = p.mode === "points" ? "points" : "stamps";
  return (
    <>
      <div className="app-top"><div><h1>Loyalty card</h1><p className="muted" style={{ margin: 0 }}>A digital stamp or points card. It fills up by itself every time you log a visit or bill a customer&apos;s mobile number.</p></div>
        <span className={`badge ${p.on ? "g" : "n"}`}>{p.on ? `On · ${p.mode === "points" ? "points" : "stamps"}` : "Off"}</span></div>
      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Members</div><div className="v">{Number(st.members)}</div><div className="s">{Number(st.active)} earned in 30 days</div></div>
        {p.mode === "points" ? (
          <>
            <div className="app-card stat"><div className="k">Points given · 30 days</div><div className="v">{Number(st.pts_given).toLocaleString("en-IN")}</div></div>
            <div className="app-card stat"><div className="k">Points used · 30 days</div><div className="v">{Number(st.pts_used).toLocaleString("en-IN")}</div><div className="s">{inr(Math.round(Number(st.pts_used) * p.pointValue))} off bills</div></div>
            <div className="app-card stat"><div className="k">Points not used yet</div><div className="v">{Number(st.points_out).toLocaleString("en-IN")}</div><div className="s">worth {inr(Math.floor(Number(st.points_out) * p.pointValue))}</div></div>
          </>
        ) : (
          <>
            <div className="app-card stat"><div className="k">Stamps given · 30 days</div><div className="v">{Number(st.stamps_given)}</div></div>
            <div className="app-card stat"><div className="k">Rewards used · 30 days</div><div className="v">{Number(st.rewards)}</div><div className="s">{inr(Number(st.rewards) * p.rewardValue)} value</div></div>
            <div className="app-card stat"><div className="k">Rewards ready now</div><div className="v">{ready}</div></div>
          </>
        )}
      </div>

      <Editor business={biz.name} init={{ active: !!biz.loyalty_active, mode: p.mode, needed: p.needed || 6, minBill: p.minBill, reward: p.reward, rewardValue: p.rewardValue, per100: p.per100, pointValue: p.pointValue, theme: p.theme }} />

      <div style={{ display: "grid", gap: 18, marginTop: 18 }}>
        <div className="app-card" style={{ overflowX: "auto" }}>
          <div className="app-top" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>Members ({members.length})</h2>
            <form className="btn-row"><input name="q" defaultValue={q} placeholder="Find name or number" style={{ width: 200 }} /><button className="app-btn sm">Find</button></form>
          </div>
          {p.mode === "stamps" && ready > 0 && (
            <div className="chips"><Link href="/app/loyalty"><button className={sp.show !== "ready" ? "on" : ""}>All</button></Link><Link href="/app/loyalty?show=ready"><button className={sp.show === "ready" ? "on" : ""}>🎁 Reward ready ({ready})</button></Link></div>
          )}
          {shown.length === 0 ? <p className="muted">{q ? "Nobody matches that." : "Nobody has stamps or points yet. They appear here after their first visit."}</p> : (
            <table>
              <thead><tr><th>Customer</th><th>{p.mode === "points" ? "Points" : "Stamps"}</th><th>Rewards used</th><th>Last visit</th><th>Correct</th></tr></thead>
              <tbody>{shown.map((c) => (
                <tr key={String(c.id)}>
                  <td><b>{String(c.name || "—")}</b><br /><span className="muted" style={{ fontSize: 13 }}>+{String(c.phone)}</span></td>
                  <td>{p.mode === "points" ? <><b>{Number(c.points)}</b> <span className="muted" style={{ fontSize: 13 }}>(₹{Math.floor(Number(c.points) * p.pointValue)})</span></> : (
                    <><div className="stamps">{Array.from({ length: p.needed }, (_, i) => <i key={i} className={i < Number(c.stamps) ? "on" : ""} />)}</div>
                      {Number(c.stamps) >= p.needed && <span className="badge g" style={{ marginTop: 6 }}>Reward ready</span>}</>
                  )}</td>
                  <td>{String(c.rewards)}</td>
                  <td>{c.last_visit ? fmtDate(c.last_visit) : "—"}</td>
                  <td><Adjust id={Number(c.id)} unit={unit} /></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
        <div className="app-card">
          <h2>Recent activity</h2>
          {activity.length === 0 ? <p className="muted">Stamps, points and rewards show here as they happen.</p> : (
            <ul className="attn lo-act">{activity.map((a, i) => (
              <li key={i}>
                <b>{String(a.name || `+${a.phone}`)}</b>{" "}
                {a.kind === "adjust" ? <>corrected by hand: {Number(a.stamps) ? `${Number(a.stamps) > 0 ? "+" : ""}${a.stamps} stamps` : `${Number(a.points) > 0 ? "+" : ""}${a.points} points`}{a.note ? ` (${a.note})` : ""}</>
                  : a.reward_redeemed ? <>used their reward 🎁{Number(a.stamps) ? `, +${a.stamps} stamp` : ""}</>
                  : Number(a.points_redeemed) ? <>used {String(a.points_redeemed)} points</>
                  : Number(a.stamps) ? <>got {Number(a.stamps) === 1 ? "a stamp" : `${a.stamps} stamps`}</>
                  : <>earned {String(a.points)} points</>}
                <span className="muted" style={{ fontSize: 13 }}> · {fmtDate(a.created_at)}</span>
              </li>
            ))}</ul>
          )}
        </div>
      </div>
    </>
  );
}
