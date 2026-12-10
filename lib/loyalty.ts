import { requireSql } from "./db";
import { couponDiscount, type CouponRow } from "./pos";
import { todayIST } from "./biz";

// ===== Loyalty card (stamps or points) =====
export type Program = {
  on: boolean; mode: "stamps" | "points"; needed: number; minBill: number;
  reward: string; rewardValue: number; per100: number; pointValue: number; theme: string;
};
type BizLoyalty = {
  loyalty_active?: boolean | null; loyalty_mode?: string; stamps_needed: number; stamp_min_bill?: number | string;
  reward_text: string; reward_value: number; points_per_100?: number | string; point_value?: number | string; card_theme?: string;
};
export const THEMES = ["amber", "teal", "indigo", "dark"] as const;

export function program(b: BizLoyalty): Program {
  const mode = b.loyalty_mode === "points" ? "points" : "stamps";
  const needed = Number(b.stamps_needed) || 0;
  return {
    on: !!b.loyalty_active && (mode === "points" || needed > 0),
    mode, needed, minBill: Number(b.stamp_min_bill) || 0,
    reward: b.reward_text || "", rewardValue: Number(b.reward_value) || 0,
    per100: Number(b.points_per_100 ?? 5) || 0, pointValue: Number(b.point_value ?? 1) || 0,
    theme: (THEMES as readonly string[]).includes(String(b.card_theme)) ? String(b.card_theme) : "amber",
  };
}

export type Balance = { stamps: number; points: number };
export type LoyaltyResult = {
  error?: string; discount: number; redeemed: boolean; pointsRedeemed: number;
  stampsEarned: number; pointsEarned: number; notes: string[];
};

/**
 * Works out the loyalty side of a visit or bill. `gross` is the bill before discounts,
 * `otherDiscount` what coupons and manual discounts already took off.
 */
export function applyLoyalty(p: Program, bal: Balance | undefined, o: { gross: number; otherDiscount: number; redeemReward?: boolean; redeemPoints?: number; stamps?: number }): LoyaltyResult {
  const r: LoyaltyResult = { discount: 0, redeemed: false, pointsRedeemed: 0, stampsEarned: 0, pointsEarned: 0, notes: [] };
  const b = bal || { stamps: 0, points: 0 };
  const left = () => Math.max(0, o.gross - o.otherDiscount - r.discount);
  if (o.redeemReward) {
    if (!p.on || p.mode !== "stamps") return { ...r, error: "Turn on a stamp card in Loyalty card first." };
    if (b.stamps < p.needed) return { ...r, error: `This customer has ${b.stamps} of ${p.needed} stamps, so the reward isn't ready yet.` };
    r.redeemed = true;
    r.discount += Math.min(p.rewardValue, left());
    r.notes.push(`Reward: ${p.reward || "loyalty reward"}`);
  }
  const want = Math.max(0, Math.floor(Number(o.redeemPoints) || 0));
  if (want > 0) {
    if (!p.on || p.mode !== "points") return { ...r, error: "Turn on a points card in Loyalty card first." };
    if (!bal) return { ...r, error: "Add the customer's mobile number to use their points." };
    if (p.pointValue <= 0) return { ...r, error: "Set the value of 1 point in Loyalty card first." };
    const pts = Math.min(want, b.points, Math.floor(left() / p.pointValue));
    if (pts <= 0) return { ...r, error: b.points <= 0 ? "This customer has no points yet." : "Nothing left on the bill to pay with points." };
    r.pointsRedeemed = pts;
    r.discount += pts * p.pointValue;
    r.notes.push(`Redeemed ${pts} points`);
  }
  if (p.on && p.mode === "stamps") {
    if (o.gross >= p.minBill) r.stampsEarned = Math.min(Math.max(1, Math.floor(Number(o.stamps) || 1)), 10);
    else r.notes.push(`No stamp: bill under ₹${p.minBill}`);
  }
  if (p.on && p.mode === "points") r.pointsEarned = Math.floor((left() / 100) * p.per100);
  r.discount = Math.round(r.discount * 100) / 100;
  return r;
}

/** One line for staff after a visit, e.g. "Priya has 4 of 6 stamps." */
export function progressLine(p: Program, who: string, bal: Balance) {
  if (!p.on) return "";
  if (p.mode === "points") return `${who} now has ${bal.points} points (worth ₹${Math.floor(bal.points * p.pointValue)}).`;
  return bal.stamps >= p.needed ? `${who} has ${bal.stamps} stamps: reward ready next visit!` : `${who} has ${bal.stamps} of ${p.needed} stamps.`;
}

// ===== Coupons =====
export const FOR_WHOM: Record<string, string> = {
  everyone: "Everyone",
  first_visit: "First visit only",
  birthday: "Birthday month only",
  regulars: "Regulars (5+ visits)",
};

/** Checks a coupon for a bill, including who may use it. Customer rules need the customer's mobile. */
export async function checkCoupon(bizId: number, code: string, amount: number, phone: string): Promise<{ coupon?: CouponRow; off?: number; error?: string }> {
  const sql = requireSql();
  const [row] = (await sql`
    SELECT co.*, cu.id AS cust_id, cu.birthday,
      (SELECT count(*) FROM visits v WHERE v.customer_id = cu.id)::int AS cust_visits,
      (SELECT count(*) FROM visits v WHERE v.customer_id = cu.id AND v.coupon_code = co.code)::int AS cust_used
    FROM coupons co LEFT JOIN customers cu ON cu.business_id = co.business_id AND cu.phone = ${phone || "-"}
    WHERE co.business_id = ${bizId} AND co.code = ${code}`) as (CouponRow & { for_whom: string; once_per_customer: boolean; cust_id: number | null; birthday: Date | string | null; cust_visits: number; cust_used: number })[];
  const r = couponDiscount(row, amount, todayIST());
  if (r.error) return r;
  const needPhone = row.for_whom !== "everyone" || row.once_per_customer;
  if (needPhone && !phone) return { error: `Coupon ${code} is for ${row.once_per_customer && row.for_whom === "everyone" ? "one use per customer" : FOR_WHOM[row.for_whom]?.toLowerCase()}. Add the customer's mobile number.` };
  if (row.for_whom === "first_visit" && row.cust_visits > 0) return { error: `Coupon ${code} is only for a customer's first visit.` };
  if (row.for_whom === "regulars" && row.cust_visits < 5) return { error: `Coupon ${code} is only for regulars with 5 or more visits.` };
  if (row.for_whom === "birthday") {
    const bd = row.birthday instanceof Date ? row.birthday.toISOString().slice(5, 7) : row.birthday ? String(row.birthday).slice(5, 7) : "";
    if (!bd) return { error: `Coupon ${code} is a birthday offer, and this customer's birthday isn't saved.` };
    if (bd !== todayIST().slice(5, 7)) return { error: `Coupon ${code} only works in the customer's birthday month.` };
  }
  if (row.once_per_customer && row.cust_used > 0) return { error: `This customer has already used coupon ${code}.` };
  return { coupon: row, off: r.off };
}

/** The coupon's status for the list: Off / Expired / Used up / Live. */
export function couponStatus(c: { active: boolean; expires_on: Date | string | null; uses: number; max_uses: number }) {
  const exp = c.expires_on instanceof Date ? c.expires_on.toISOString().slice(0, 10) : c.expires_on ? String(c.expires_on).slice(0, 10) : "";
  if (!c.active) return { label: "Off", cls: "n" };
  if (exp && exp < todayIST()) return { label: "Expired", cls: "r" };
  if (Number(c.max_uses) > 0 && Number(c.uses) >= Number(c.max_uses)) return { label: "Used up", cls: "" };
  return { label: "Live", cls: "g" };
}
