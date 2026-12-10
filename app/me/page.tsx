import { requireSql } from "@/lib/db";
import { brand } from "@/lib/content";
import { requireCustomer } from "@/lib/me";
import { fmtDate } from "@/lib/biz";
import { program } from "@/lib/loyalty";
import LoyaltyCard from "@/components/LoyaltyCard";
import Empty from "./Empty";

type Card = { id: number; business: string; city: string; stamps: number; points: number; rewards: number; visits: number; last: Date | null; b: Parameters<typeof program>[0] };

export default async function MyCards() {
  const me = await requireCustomer();
  const sql = requireSql();
  const cards = (await sql`
    SELECT c.id, b.name AS business, b.city, c.stamps, c.points, c.rewards,
           jsonb_build_object('loyalty_active', b.loyalty_active, 'loyalty_mode', b.loyalty_mode, 'stamps_needed', b.stamps_needed,
             'stamp_min_bill', b.stamp_min_bill, 'reward_text', b.reward_text, 'reward_value', b.reward_value,
             'points_per_100', b.points_per_100, 'point_value', b.point_value, 'card_theme', b.card_theme) AS b,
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
            const p = program(c.b);
            const foot = `${c.visits} visit${c.visits === 1 ? "" : "s"}${c.rewards > 0 ? ` · ${c.rewards} reward${c.rewards === 1 ? "" : "s"} used` : ""}${c.last ? ` · last ${fmtDate(c.last)}` : ""}`;
            if (!p.on) return (
              <div key={c.id} className="app-card me-card">
                <div className="me-top"><div><b>{c.business}</b>{c.city && <span className="muted"> · {c.city}</span>}</div></div>
                <p className="muted" style={{ margin: 0 }}>This shop hasn&apos;t started a loyalty card yet.</p>
                <div className="foot muted">{foot}</div>
              </div>
            );
            const ready = p.mode === "stamps" && c.stamps >= p.needed;
            return (
              <div key={c.id}>
                <LoyaltyCard business={c.business + (c.city ? ` · ${c.city}` : "")} mode={p.mode} needed={p.needed} stamps={c.stamps} points={c.points}
                  reward={p.reward} per100={p.per100} pointValue={p.pointValue} theme={p.theme}
                  footer={ready ? "Show this at the counter to claim your reward. " + foot : p.mode === "points" ? `Tell the cashier how many points to use. ${foot}` : foot} />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
