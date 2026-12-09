import { after } from "next/server";
import { requireSql } from "./db";
import { autoMessage } from "./wa-auto";
import { calc, couponDiscount, MODES, type CouponRow, type Line } from "./pos";
import { normalizePhone } from "./users";
import { n, todayIST } from "./biz";

type Biz = { id: number; gst_inclusive: boolean; stamps_needed: number; reward_value: number; reward_text: string };
export type BillInput = {
  items?: { id?: number; name?: string; price?: number; qty?: number; gst_rate?: number }[];
  payment_mode?: string; phone?: string; name?: string; table_name?: string;
  coupon?: string; extra_discount?: number; redeem?: boolean; order_id?: number;
};

/** Resolves cart lines against the menu (GST rate always comes from the menu item). */
export async function resolveLines(bizId: number, items: BillInput["items"]): Promise<{ lines?: Line[]; error?: string }> {
  const list = (Array.isArray(items) ? items : []).slice(0, 200);
  if (!list.length) return { error: "Add at least one item to the bill." };
  const sql = requireSql();
  const ids = list.map((i) => Number(i.id)).filter((x) => x > 0);
  const menu = ids.length ? await sql`SELECT id, name, price, gst_rate FROM menu_items WHERE business_id = ${bizId} AND id = ANY(${ids})` : [];
  const byId = new Map(menu.map((m) => [Number(m.id), m]));
  const lines: Line[] = [];
  for (const i of list) {
    const qty = Number(i.qty);
    if (!(qty > 0) || qty > 1000) return { error: "Quantity must be more than 0." };
    if (i.id) {
      const m = byId.get(Number(i.id));
      if (!m) return { error: "An item on this bill is no longer on your menu." };
      const price = i.price != null && Number(i.price) >= 0 ? Number(i.price) : n(m.price);
      lines.push({ item_id: Number(m.id), name: String(m.name), price, qty, gst_rate: n(m.gst_rate) });
    } else {
      const name = String(i.name || "").trim().slice(0, 120);
      const price = Number(i.price);
      if (!name || !(price >= 0)) return { error: "Custom items need a name and a price." };
      lines.push({ item_id: null, name, price, qty, gst_rate: Math.min(28, Math.max(0, Number(i.gst_rate) || 0)) });
    }
  }
  return { lines };
}

/** Works out discounts (coupon, reward, extra) without saving anything. */
export async function priceBill(biz: Biz, body: BillInput) {
  const sql = requireSql();
  const { lines, error } = await resolveLines(biz.id, body.items);
  if (error || !lines) return { error };
  const gross = lines.reduce((s, l) => s + l.price * l.qty, 0);
  let discount = Math.max(0, Number(body.extra_discount) || 0);
  const notes: string[] = [];
  let coupon: CouponRow | undefined;
  const code = String(body.coupon || "").trim().toUpperCase().slice(0, 40);
  if (code) {
    [coupon] = (await sql`SELECT * FROM coupons WHERE business_id = ${biz.id} AND code = ${code}`) as CouponRow[];
    const r = couponDiscount(coupon, gross, todayIST());
    if (r.error) return { error: r.error };
    discount += r.off!;
    notes.push(`Coupon ${code}`);
  }
  const phone = body.phone ? normalizePhone(String(body.phone).slice(0, 30)) : "";
  if (body.phone && !phone) return { error: "That mobile number doesn't look right." };
  let customer: { id: number; stamps: number; name: string } | undefined;
  if (phone) [customer] = (await sql`SELECT id, stamps, name FROM customers WHERE business_id = ${biz.id} AND phone = ${phone}`) as typeof customer[];
  let redeemed = false;
  if (body.redeem) {
    if (biz.stamps_needed <= 0) return { error: "Set up your loyalty card first." };
    if (!customer || customer.stamps < biz.stamps_needed) return { error: "This customer's reward isn't ready yet." };
    redeemed = true;
    discount += n(biz.reward_value);
    notes.push(`Reward: ${biz.reward_text || "loyalty reward"}`);
  }
  const totals = calc(lines, discount, biz.gst_inclusive);
  return { lines, totals, coupon, code, phone, customer, redeemed, notes };
}

export async function saveBill(biz: Biz, userId: number, body: BillInput) {
  const sql = requireSql();
  const p = await priceBill(biz, body);
  if (p.error || !p.lines || !p.totals) return { error: p.error };
  const { lines, totals, coupon, code, phone, redeemed } = p;
  const mode = (MODES as readonly string[]).includes(String(body.payment_mode)) ? String(body.payment_mode) : "cash";
  const name = String(body.name || "").trim().slice(0, 120);
  const table = String(body.table_name || "").trim().slice(0, 30);

  let customerId: number | null = null;
  let stampsAdded = 0;
  let reward = "";
  if (phone) {
    const [c] = await sql`INSERT INTO customers (business_id, phone, name) VALUES (${biz.id}, ${phone}, ${name})
      ON CONFLICT (business_id, phone) DO UPDATE SET name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE customers.name END
      RETURNING id, stamps, name`;
    customerId = Number(c.id);
    stampsAdded = biz.stamps_needed > 0 ? 1 : 0;
    const newStamps = Number(c.stamps) + stampsAdded - (redeemed ? biz.stamps_needed : 0);
    await sql`UPDATE customers SET stamps = ${newStamps}, rewards = rewards + ${redeemed ? 1 : 0} WHERE id = ${customerId}`;
    if (biz.stamps_needed > 0) reward = newStamps >= biz.stamps_needed ? `${c.name || name || "Customer"} has a reward ready next visit` : `${newStamps} of ${biz.stamps_needed} stamps`;
  }

  let bill: Record<string, unknown> | undefined;
  for (let attempt = 0; attempt < 5 && !bill; attempt++) {
    try {
      [bill] = await sql`INSERT INTO bills (business_id, bill_no, customer_id, customer_name, phone, table_name, subtotal, discount, taxable, gst, total, payment_mode, coupon_code, created_by)
        VALUES (${biz.id}, (SELECT coalesce(max(bill_no), 0) + 1 FROM bills WHERE business_id = ${biz.id}), ${customerId}, ${name}, ${phone}, ${table},
                ${totals.subtotal}, ${totals.discount}, ${totals.taxable}, ${totals.gst}, ${totals.total}, ${mode}, ${code || null}, ${userId})
        RETURNING id, bill_no`;
    } catch (e) { if (!/duplicate key/i.test((e as Error).message) || attempt === 4) throw e; }
  }
  const billId = Number(bill!.id);
  await sql`INSERT INTO bill_items (bill_id, item_id, name, price, qty, gst_rate)
            SELECT ${billId}, x.item_id, x.name, x.price, x.qty, x.gst_rate
            FROM jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) AS x(item_id bigint, name text, price numeric, qty numeric, gst_rate numeric)`;
  for (const l of lines) if (l.item_id) await sql`UPDATE menu_items SET stock = greatest(stock - ${l.qty}, 0) WHERE id = ${l.item_id} AND stock IS NOT NULL`;
  if (coupon) await sql`UPDATE coupons SET uses = uses + 1 WHERE id = ${coupon.id}`;
  if (customerId) await sql`INSERT INTO visits (business_id, customer_id, amount, stamps_added, reward_redeemed, discount, coupon_code, created_by, bill_id)
      VALUES (${biz.id}, ${customerId}, ${Math.round(totals.total)}, ${stampsAdded}, ${redeemed}, ${Math.round(totals.discount)}, ${code || null}, ${userId}, ${billId})`;
  if (customerId) { const cid = customerId; after(() => autoMessage(biz.id, cid, "thanks")); }
  if (body.order_id) await sql`UPDATE orders SET status = 'billed', bill_id = ${billId} WHERE id = ${Number(body.order_id)} AND business_id = ${biz.id}`;
  return { id: billId, bill_no: Number(bill!.bill_no), totals: { subtotal: totals.subtotal, discount: totals.discount, taxable: totals.taxable, gst: totals.gst, total: totals.total }, reward };
}

export async function cancelBill(biz: Biz, billId: number) {
  const sql = requireSql();
  const [b] = await sql`UPDATE bills SET status = 'cancelled' WHERE id = ${billId} AND business_id = ${biz.id} AND status = 'paid' RETURNING id, coupon_code`;
  if (!b) return { error: "That bill is already cancelled." };
  const [v] = await sql`DELETE FROM visits WHERE bill_id = ${billId} RETURNING customer_id, stamps_added, reward_redeemed`;
  if (v?.customer_id) await sql`UPDATE customers SET stamps = greatest(stamps - ${v.stamps_added} + ${v.reward_redeemed ? biz.stamps_needed : 0}, 0),
      rewards = greatest(rewards - ${v.reward_redeemed ? 1 : 0}, 0) WHERE id = ${v.customer_id}`;
  if (b.coupon_code) await sql`UPDATE coupons SET uses = greatest(uses - 1, 0) WHERE business_id = ${biz.id} AND code = ${b.coupon_code}`;
  await sql`UPDATE menu_items m SET stock = m.stock + bi.qty FROM bill_items bi WHERE bi.bill_id = ${billId} AND bi.item_id = m.id AND m.stock IS NOT NULL`;
  return { ok: true };
}
