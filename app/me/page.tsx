import { requireSql } from "@/lib/db";
import { brand } from "@/lib/content";
import { requireCustomer } from "@/lib/me";
import { fmtDate } from "@/lib/biz";
import Empty from "./Empty";

type Card = { id: number; business: string; city: string; stamps: number; needed: number; reward: string; rewards: number; visits: number; last: Date | null };

export default async function MyCards() {
  const me = await requireCustomer();
  const sql = requireSql();
  const cards = (await sql`
    SELECT c.id, b.name AS business, b.city, c.stamps, b.stamps_needed AS needed, b.reward_text AS reward, c.rewards,
           (SELECT count(*)::int FROM visits v WHERE v.customer_id = c.id) AS visits,
           (SELECT max(created_at) FROM visits v WHERE v.customer_id = c.id) AS last
    FROM customers c JOIN businesses b ON b.id = c.business_id
    WHERE c.phone = ${me.phone}
    ORDER BY last DESC NULLS LAST, c.created_at DESC`) as Card[];

  return (
    <>
      <h1>My cards</h1>
      {cards.length === 0 ? (
        <Empty icon="🎟" title="No cards yet.">
          When you visit a business that uses {brand.name}, ask them to log your visit with this phone number. Your loyalty card shows up here.
        </Empty>
      ) : (
        <div className="me-cards">
          {cards.map((c) => {
            const has = c.needed > 0;
            const ready = has && c.stamps >= c.needed;
            return (
              <div key={c.id} className={`app-card me-card${ready ? " ready" : ""}`}>
                <div className="me-top">
                  <div><b>{c.business}</b>{c.city && <span className="muted"> · {c.city}</span>}</div>
                  {ready && <span className="badge g">Reward ready</span>}
                </div>
                {has ? (
                  <>
                    <div className="stamps big">{Array.from({ length: c.needed }, (_, i) => <i key={i} className={i < c.stamps ? "on" : ""} />)}</div>
                    <p className="muted" style={{ margin: 0 }}>
                      {ready ? <>Show this at the counter to get <b>{c.reward}</b>.</> : <>{c.stamps} of {c.needed} stamps · {c.needed - c.stamps} more for <b>{c.reward}</b></>}
                    </p>
                  </>
                ) : (
                  <p className="muted" style={{ margin: 0 }}>This shop hasn&apos;t started a stamp card yet.</p>
                )}
                <div className="foot muted">
                  {c.visits} visit{c.visits === 1 ? "" : "s"}{c.rewards > 0 && ` · ${c.rewards} reward${c.rewards === 1 ? "" : "s"} earned`}{c.last && ` · last ${fmtDate(c.last)}`}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
