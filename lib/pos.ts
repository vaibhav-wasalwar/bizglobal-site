// Billing maths shared by the POS screen, bill saving and GST reports.
export type Line = { item_id?: number | null; name: string; price: number; qty: number; gst_rate: number };
export type Totals = { subtotal: number; discount: number; taxable: number; gst: number; total: number };

const r2 = (x: number) => Math.round(x * 100) / 100;

/** Spreads the discount across lines and works out GST, for prices that include or exclude GST. */
export function calc(lines: Line[], discountIn: number, inclusive: boolean): Totals & { byRate: Record<string, { taxable: number; tax: number }> } {
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const discount = Math.min(Math.max(0, discountIn || 0), subtotal);
  const f = subtotal > 0 ? (subtotal - discount) / subtotal : 0;
  let gst = 0;
  const byRate: Record<string, { taxable: number; tax: number }> = {};
  for (const l of lines) {
    const L = l.price * l.qty * f;
    const r = l.gst_rate || 0;
    const tax = inclusive ? (L * r) / (100 + r) : (L * r) / 100;
    gst += tax;
    const k = String(r);
    byRate[k] = byRate[k] || { taxable: 0, tax: 0 };
    byRate[k].taxable += inclusive ? L - tax : L;
    byRate[k].tax += tax;
  }
  const taxable = inclusive ? subtotal - discount - gst : subtotal - discount;
  return { subtotal: r2(subtotal), discount: r2(discount), taxable: r2(taxable), gst: r2(gst), total: r2(taxable + gst), byRate };
}

export type CouponRow = { id: number; code: string; kind: string; value: number; min_bill: number; max_discount: number; max_uses: number; uses: number; active: boolean; expires_on: Date | string | null };

/** Returns the discount for a coupon on a bill amount, or an error message. */
export function couponDiscount(c: CouponRow | undefined, amount: number, today: string): { off?: number; error?: string } {
  if (!c || !c.active) return { error: "That coupon code isn't valid." };
  const exp = c.expires_on instanceof Date ? c.expires_on.toISOString().slice(0, 10) : c.expires_on ? String(c.expires_on).slice(0, 10) : "";
  if (exp && exp < today) return { error: `Coupon ${c.code} has expired.` };
  if (Number(c.max_uses) > 0 && Number(c.uses) >= Number(c.max_uses)) return { error: `Coupon ${c.code} has been used the maximum number of times.` };
  if (Number(c.min_bill) > 0 && amount < Number(c.min_bill)) return { error: `Coupon ${c.code} needs a bill of at least ₹${c.min_bill}.` };
  let off = c.kind === "percent" ? (amount * Number(c.value)) / 100 : Number(c.value);
  if (c.kind === "percent" && Number(c.max_discount) > 0) off = Math.min(off, Number(c.max_discount));
  return { off: r2(Math.min(off, amount)) };
}

export const MODES = ["cash", "upi", "card", "other"] as const;
