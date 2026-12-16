import { after } from "next/server";
import { requireSql } from "./db";
import { autoMessage } from "./wa-auto";
import { calc, couponDiscount, MODES, type CouponRow, type Line } from "./pos";
import { applyLoyalty, checkCoupon, program, progressLine, type Program } from "./loyalty";
import { normalizePhone } from "./users";
import { n } from "./biz";
import { syncBillStock } from "./inventory";


type Biz = Parameters<typeof program>[0] & { id: number; gst_inclusive: boolean };
export type BillInput = {
  items?: { id?: number; name?: string; price?: number; qty?: number; gst_rate?: number }[];
  payment_mode?: string; phone?: string; name?: string; table_name?: string;
  coupon?: string; extra_discount?: number; redeem?: boolean; redeem_points?: number; order_id?: number; order_ids?: number[];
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

/** Works out discounts (coupon, loyalty, extra) without saving anything. */
export async function priceBill(biz: Biz, body: BillInput) {
  const sql = requireSql();
  const { lines, error } = await resolveLines(biz.id, body.items);
  if (error || !lines) return { error };
  const gross = lines.reduce((s, l) => s + l.price * l.qty, 0);
  let discount = Math.max(0, Number(body.extra_discount) || 0);
  const notes: string[] = [];
  const phone = body.phone ? normalizePhone(String(body.phone).slice(0, 30)) : "";
  if (body.phone && !phone) return { error: "That mobile number doesn't look right." };
  let coupon: CouponRow | undefined;
  const code = String(body.coupon || "").trim().toUpperCase().slice(0, 40);
  if (code) {
    const r = await checkCoupon(biz.id, code, gross, phone);
    if (r.error) return { error: r.error };
    coupon = r.coupon;
    discount += r.off!;
    notes.push(`Coupon ${code}`);
  }
  let customer: { id: number; stamps: number; points: number; name: string } | undefined;
  if (phone) [customer] = (await sql`SELECT id, stamps, points, name FROM customers WHERE business_id = ${biz.id} AND phone = ${phone}`) as typeof customer[];
  const p = program(biz);
  if ((body.redeem || Number(body.redeem_points) > 0) && !phone) return { error: "Add the customer's mobile number to use their loyalty card." };
  const loyalty = applyLoyalty(p, customer ? { stamps: Number(customer.stamps), points: Number(customer.points) } : undefined,
    { gross, otherDiscount: discount, redeemReward: !!body.redeem, redeemPoints: Number(body.redeem_points) || 0 });
  if (loyalty.error) return { error: loyalty.error };
  discount += loyalty.discount;
  notes.push(...loyalty.notes);
  const totals = calc(lines, discount, biz.gst_inclusive);
  // Points are earned on what the customer actually pays.
  if (p.on && p.mode === "points") loyalty.pointsEarned = Math.floor((totals.total / 100) * p.per100);
  if (!phone) { loyalty.stampsEarned = 0; loyalty.pointsEarned = 0; }
  const balance = customer ? { stamps: Number(customer.stamps), points: Number(customer.points) } : null;
  return { lines, totals, coupon, code, phone, customer, loyalty, program: p, balance, notes };
}

export async function saveBill(biz: Biz, userId: number, body: BillInput) {
  const sql = requireSql();
  const orderIds = [...new Set([...(Array.isArray(body.order_ids) ? body.order_ids : []), body.order_id].map(Number).filter((x) => x > 0))].slice(0, 100);
  if (orderIds.length) {
    const closed = await sql`SELECT id FROM orders WHERE id = ANY(${orderIds}) AND business_id = ${biz.id} AND status IN ('billed', 'cancelled') ORDER BY id`;
    if (closed.length) return { error: `Order ${closed.map((o) => `#${o.id}`).join(", ")} was already billed or cancelled. Check the table and try again.` };
  }
  const pr = await priceBill(biz, body);
  if (pr.error || !pr.lines || !pr.totals || !pr.loyalty) return { error: pr.error };
  const { lines, totals, coupon, code, phone, loyalty: l } = pr;
  const p = pr.program as Program;
  const mode = (MODES as readonly string[]).includes(String(body.payment_mode)) ? String(body.payment_mode) : "cash";
  const name = String(body.name || "").trim().slice(0, 120);
  const table = String(body.table_name || "").trim().slice(0, 30);

  let customerId: number | null = null;
  let reward = "";
  if (phone) {
    const [c] = await sql`INSERT INTO customers (business_id, phone, name, stamps, points) VALUES (${biz.id}, ${phone}, ${name}, ${l.stampsEarned}, ${l.pointsEarned})
      ON CONFLICT (business_id, phone) DO UPDATE SET
        name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE customers.name END,
        stamps = greatest(customers.stamps + ${l.stampsEarned} - ${l.redeemed ? p.needed : 0}, 0),
        points = greatest(customers.points + ${l.pointsEarned} - ${l.pointsRedeemed}, 0),
        rewards = customers.rewards + ${l.redeemed ? 1 : 0}
      RETURNING id, stamps, points, name`;
    customerId = Number(c.id);
    reward = progressLine(p, String(c.name || name || "Customer"), { stamps: Number(c.stamps), points: Number(c.points) }).replace(/[.!]$/, "");
    if (l.pointsEarned) reward = `+${l.pointsEarned} points. ${reward}`;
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
  for (const ln of lines) if (ln.item_id) await sql`UPDATE menu_items SET stock = greatest(stock - ${ln.qty}, 0) WHERE id = ${ln.item_id} AND stock IS NOT NULL`;
  if (coupon) await sql`UPDATE coupons SET uses = uses + 1 WHERE id = ${coupon.id}`;
  if (customerId) await sql`INSERT INTO visits (business_id, customer_id, amount, stamps_added, reward_redeemed, discount, coupon_code, points_earned, points_redeemed, created_by, bill_id)
      VALUES (${biz.id}, ${customerId}, ${Math.round(totals.total)}, ${l.stampsEarned}, ${l.redeemed}, ${Math.round(totals.discount)}, ${code || null}, ${l.pointsEarned}, ${l.pointsRedeemed}, ${userId}, ${billId})`;
  if (customerId) { const cid = customerId; after(() => autoMessage(biz.id, cid, "thanks")); }
  if (orderIds.length) await sql`UPDATE orders SET status = 'billed', bill_id = ${billId} WHERE id = ANY(${orderIds}) AND business_id = ${biz.id} AND status <> 'billed'`;
  after(() => syncBillStock(biz.id, billId, userId)); // ingredients, from the dishes' recipes
  return { id: billId, bill_no: Number(bill!.bill_no), totals: { subtotal: totals.subtotal, discount: totals.discount, taxable: totals.taxable, gst: totals.gst, total: totals.total }, reward };
}

export async function cancelBill(biz: Biz, billId: number) {
  const sql = requireSql();
  const [b] = await sql`UPDATE bills SET status = 'cancelled' WHERE id = ${billId} AND business_id = ${biz.id} AND status = 'paid' RETURNING id, coupon_code`;
  if (!b) return { error: "That bill is already cancelled." };
  const [v] = await sql`DELETE FROM visits WHERE bill_id = ${billId} RETURNING customer_id, stamps_added, reward_redeemed, points_earned, points_redeemed`;
  if (v?.customer_id) await sql`UPDATE customers SET stamps = greatest(stamps - ${v.stamps_added} + ${v.reward_redeemed ? biz.stamps_needed : 0}, 0),
      points = greatest(points - ${v.points_earned} + ${v.points_redeemed}, 0),
      rewards = greatest(rewards - ${v.reward_redeemed ? 1 : 0}, 0) WHERE id = ${v.customer_id}`;
  if (b.coupon_code) await sql`UPDATE coupons SET uses = greatest(uses - 1, 0) WHERE business_id = ${biz.id} AND code = ${b.coupon_code}`;
  await sql`UPDATE menu_items m SET stock = m.stock + bi.qty FROM bill_items bi WHERE bi.bill_id = ${billId} AND bi.item_id = m.id AND m.stock IS NOT NULL`;
  after(() => syncBillStock(biz.id, billId));
  return { ok: true };
}

// ===== Adding items to a saved bill =====
// The bill keeps its number, customer, coupon and any loyalty reward used. Items, table,
// payment mode and extra discount can change; totals, GST, stock and loyalty are worked out again.
export const EDIT_HOURS = 24;

type SavedBill = Record<string, unknown> & { id: number; bill_no: number; phone: string; coupon_code: string | null };
type SavedVisit = { id: number; customer_id: number; stamps_added: number; reward_redeemed: boolean; points_earned: number; points_redeemed: number } | undefined;

async function loadSaved(biz: Biz, billId: number) {
  const sql = requireSql();
  const [bill] = (await sql`SELECT *, created_at > now() - make_interval(hours => ${EDIT_HOURS}) AS recent
    FROM bills WHERE id = ${billId} AND business_id = ${biz.id}`) as SavedBill[];
  if (!bill) return { error: "Bill not found." };
  if (bill.status !== "paid") return { error: "This bill is cancelled, so items can't be added." };
  if (!bill.recent) return { error: `Items can only be added to bills from the last ${EDIT_HOURS} hours.` };
  const [visit] = (await sql`SELECT id, customer_id, stamps_added, reward_redeemed, points_earned, points_redeemed FROM visits WHERE bill_id = ${billId}`) as SavedVisit[];
  return { bill, visit };
}

/** Prices the new item list for a saved bill (nothing is saved). */
async function priceEdit(biz: Biz, bill: SavedBill, visit: SavedVisit, items: BillInput["items"], extra: number) {
  const sql = requireSql();
  const { lines, error } = await resolveLines(biz.id, items);
  if (error || !lines) return { error };
  const gross = lines.reduce((s, l) => s + l.price * l.qty, 0);
  let discount = Math.max(0, Number(extra) || 0);
  const code = bill.coupon_code || "";
  if (code) {
    // The coupon was checked when the bill was first saved, so only its value is worked out again.
    const [row] = (await sql`SELECT * FROM coupons WHERE business_id = ${biz.id} AND code = ${code}`) as CouponRow[];
    if (row) {
      const r = couponDiscount({ ...row, active: true, uses: 0, max_uses: 0, expires_on: null }, gross, "0000-00-00");
      if (r.error) return { error: r.error };
      discount += r.off!;
    }
  }
  const p = program(biz);
  const left = () => Math.max(0, gross - discount);
  let pointsRedeemed = 0;
  if (visit?.reward_redeemed) discount += Math.min(p.rewardValue, left());
  if (visit && Number(visit.points_redeemed) > 0 && p.pointValue > 0) {
    pointsRedeemed = Math.min(Number(visit.points_redeemed), Math.floor(left() / p.pointValue));
    discount += pointsRedeemed * p.pointValue;
  }
  const totals = calc(lines, discount, biz.gst_inclusive);
  let stampsEarned = 0, pointsEarned = 0;
  if (visit && p.on && p.mode === "stamps" && gross >= p.minBill) stampsEarned = Math.max(1, Number(visit.stamps_added));
  if (visit && p.on && p.mode === "points") pointsEarned = Math.floor((totals.total / 100) * p.per100);
  return { lines, totals, pointsRedeemed, stampsEarned, pointsEarned };
}

/** What the POS needs to reopen a saved bill: its items (still on the menu keep their link) and the extra discount. */
export async function billForEdit(biz: Biz, billId: number) {
  const s = await loadSaved(biz, billId);
  if (s.error || !s.bill) return { error: s.error };
  const sql = requireSql();
  const items = await sql`SELECT m.id AS item_id, bi.name, bi.price, bi.qty, bi.gst_rate FROM bill_items bi
    LEFT JOIN menu_items m ON m.id = bi.item_id AND m.business_id = ${biz.id} WHERE bi.bill_id = ${billId} ORDER BY bi.id`;
  const lines = items.map((i) => (i.item_id ? { id: Number(i.item_id), price: n(i.price), qty: n(i.qty) } : { name: String(i.name), price: n(i.price), qty: n(i.qty), gst_rate: n(i.gst_rate) }));
  const base = await priceEdit(biz, s.bill, s.visit, lines, 0);
  const extra = base.totals ? Math.max(0, Math.round((n(s.bill.discount) - base.totals.discount) * 100) / 100) : 0;
  const b = s.bill;
  return {
    bill: { id: b.id, bill_no: Number(b.bill_no), customer_name: String(b.customer_name || ""), phone: String(b.phone || ""), table_name: String(b.table_name || ""),
      payment_mode: String(b.payment_mode), coupon_code: String(b.coupon_code || ""), extra_discount: extra,
      reward_redeemed: !!s.visit?.reward_redeemed, points_redeemed: Number(s.visit?.points_redeemed || 0) },
    items: items.map((i) => ({ item_id: i.item_id ? Number(i.item_id) : null, name: String(i.name), price: n(i.price), qty: n(i.qty), gst_rate: n(i.gst_rate) })),
  };
}

/** Preview ({preview:true}) or save new items/totals into a saved bill. */
export async function updateBill(biz: Biz, billId: number, body: BillInput & { preview?: boolean }) {
  const sql = requireSql();
  const s = await loadSaved(biz, billId);
  if (s.error || !s.bill) return { error: s.error };
  const { bill, visit } = s;
  const pr = await priceEdit(biz, bill, visit, body.items, Number(body.extra_discount) || 0);
  if (pr.error || !pr.lines || !pr.totals) return { error: pr.error };
  const { lines, totals } = pr;
  const p = program(biz);
  if (body.preview) {
    const [c] = visit ? await sql`SELECT stamps, points, name FROM customers WHERE id = ${visit.customer_id}` : [];
    return { totals, loyalty: { on: p.on, mode: p.mode, needed: p.needed, pointValue: p.pointValue,
      customer: c ? String(c.name || "") : null, balance: c ? { stamps: Number(c.stamps), points: Number(c.points) } : null,
      stampsEarned: pr.stampsEarned - Number(visit?.stamps_added || 0), pointsEarned: pr.pointsEarned - Number(visit?.points_earned || 0),
      pointsRedeemed: pr.pointsRedeemed, redeemed: !!visit?.reward_redeemed } };
  }
  const mode = (MODES as readonly string[]).includes(String(body.payment_mode)) ? String(body.payment_mode) : String(bill.payment_mode);
  const table = body.table_name === undefined ? String(bill.table_name || "") : String(body.table_name || "").trim().slice(0, 30);

  // Stock: put back what the old bill took, then take what the new bill needs.
  await sql`UPDATE menu_items m SET stock = m.stock + bi.qty FROM bill_items bi WHERE bi.bill_id = ${billId} AND bi.item_id = m.id AND m.stock IS NOT NULL`;
  await sql`DELETE FROM bill_items WHERE bill_id = ${billId}`;
  await sql`INSERT INTO bill_items (bill_id, item_id, name, price, qty, gst_rate)
            SELECT ${billId}, x.item_id, x.name, x.price, x.qty, x.gst_rate
            FROM jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) AS x(item_id bigint, name text, price numeric, qty numeric, gst_rate numeric)`;
  for (const ln of lines) if (ln.item_id) await sql`UPDATE menu_items SET stock = greatest(stock - ${ln.qty}, 0) WHERE id = ${ln.item_id} AND stock IS NOT NULL`;
  await sql`UPDATE bills SET table_name = ${table}, payment_mode = ${mode}, subtotal = ${totals.subtotal}, discount = ${totals.discount},
            taxable = ${totals.taxable}, gst = ${totals.gst}, total = ${totals.total} WHERE id = ${billId}`;
  after(() => syncBillStock(biz.id, billId));

  let reward = "";
  if (visit) {
    const dS = pr.stampsEarned - Number(visit.stamps_added);
    const dP = pr.pointsEarned - Number(visit.points_earned) - (pr.pointsRedeemed - Number(visit.points_redeemed));
    const [c] = await sql`UPDATE customers SET stamps = greatest(stamps + ${dS}, 0), points = greatest(points + ${dP}, 0)
      WHERE id = ${visit.customer_id} RETURNING stamps, points, name`;
    await sql`UPDATE visits SET amount = ${Math.round(totals.total)}, discount = ${Math.round(totals.discount)}, stamps_added = ${pr.stampsEarned},
      points_earned = ${pr.pointsEarned}, points_redeemed = ${pr.pointsRedeemed} WHERE id = ${visit.id}`;
    if (c) reward = progressLine(p, String(c.name || bill.customer_name || "Customer"), { stamps: Number(c.stamps), points: Number(c.points) }).replace(/[.!]$/, "");
  }
  return { id: billId, bill_no: Number(bill.bill_no), totals: { subtotal: totals.subtotal, discount: totals.discount, taxable: totals.taxable, gst: totals.gst, total: totals.total }, reward };
}
