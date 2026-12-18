"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { autoMessage } from "@/lib/wa-auto";
import { requireSql } from "@/lib/db";
import { requireModule, requireOwner } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { applyLoyalty, checkCoupon, FOR_WHOM, program, progressLine, THEMES } from "@/lib/loyalty";
import { redirect } from "next/navigation";
import { normalizePhone } from "@/lib/users";
import { googleReviewUrl } from "@/lib/review-link";
import { claim, claimError } from "@/lib/claim";

export type ActionState = { ok?: boolean; message?: string; error?: string };

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const int = (f: FormData, k: string) => Math.max(0, Math.floor(Number(f.get(k) || 0)) || 0);

async function wrap(fn: () => Promise<ActionState>): Promise<ActionState> {
  try { return await fn(); }
  catch (e) {
    if ((e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw e;
    console.error("[app action]", (e as Error)?.message);
    return { error: "Something went wrong. Please try again." };
  }
}

/** Log a visit: creates/updates the customer, applies a coupon and loyalty (stamps or points). */
export async function logVisit(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { me, biz } = await requireModule("customers", "full");
    const sql = requireSql();
    const phone = normalizePhone(str(f, "phone", 30));
    if (!phone) return { error: "Please enter the customer's mobile number." };
    const name = str(f, "name", 120);
    const amount = int(f, "amount");
    const code = str(f, "coupon", 40).toUpperCase();
    const p = program(biz);

    const [cur] = await sql`SELECT stamps, points FROM customers WHERE business_id = ${biz.id} AND phone = ${phone}`;
    let discount = 0;
    const notes: string[] = [];
    let couponId: number | null = null;
    if (code) {
      const r = await checkCoupon(biz.id, code, amount, phone);
      if (r.error) return { error: r.error };
      discount += Math.round(r.off!);
      couponId = Number(r.coupon!.id);
      notes.push(`Coupon ${code} applied`);
    }
    const l = applyLoyalty(p, cur ? { stamps: Number(cur.stamps), points: Number(cur.points) } : undefined, {
      gross: amount, otherDiscount: discount, redeemReward: f.get("redeem") === "on", redeemPoints: int(f, "redeem_points"), stamps: int(f, "stamps") || 1,
    });
    if (l.error) return { error: l.error };
    discount += Math.round(l.discount);
    notes.push(...l.notes);

    // Saved together, one visit or bill at a time, so a coupon or reward can't be used twice at the same moment (lib/claim.ts).
    const q = claim(sql, { bizId: biz.id, phone, couponId, stamps: l.redeemed ? p.needed : 0, points: l.pointsRedeemed });
    const at = q.push(sql`
      INSERT INTO customers (business_id, phone, name, stamps, points, rewards)
      VALUES (${biz.id}, ${phone}, ${name}, ${l.stampsEarned}, ${l.pointsEarned}, 0)
      ON CONFLICT (business_id, phone) DO UPDATE SET
        name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE customers.name END,
        stamps = greatest(customers.stamps + ${l.stampsEarned} - ${l.redeemed ? p.needed : 0}, 0),
        points = greatest(customers.points + ${l.pointsEarned} - ${l.pointsRedeemed}, 0),
        rewards = customers.rewards + ${l.redeemed ? 1 : 0}
      RETURNING id, name, stamps, points`) - 1;
    if (couponId) q.push(sql`UPDATE coupons SET uses = uses + 1 WHERE id = ${couponId} AND business_id = ${biz.id}`);
    q.push(sql`INSERT INTO visits (business_id, customer_id, amount, stamps_added, reward_redeemed, discount, coupon_code, points_earned, points_redeemed, created_by)
              VALUES (${biz.id}, (SELECT id FROM customers WHERE business_id = ${biz.id} AND phone = ${phone}), ${amount}, ${l.stampsEarned}, ${l.redeemed}, ${discount}, ${code || null}, ${l.pointsEarned}, ${l.pointsRedeemed}, ${me.id})`);
    let res: Record<string, unknown>[][];
    try { res = (await sql.transaction(q)) as Record<string, unknown>[][]; }
    catch (e) { const why = claimError(e); if (why) return { error: why }; throw e; }
    const cust = res[at][0];
    after(() => autoMessage(biz.id, Number(cust.id), "thanks"));
    revalidatePath("/app", "layout");
    const who = String(cust.name || name || `+${phone}`);
    logActivity(me, "customers", `Logged a visit: ${who}${amount ? ` (₹${amount})` : ""}`);
    const line = progressLine(p, who, { stamps: Number(cust.stamps), points: Number(cust.points) });
    const earned = l.pointsEarned ? ` +${l.pointsEarned} points.` : "";
    return { ok: true, message: `Visit logged.${discount ? ` Discount ₹${discount}.` : ""}${earned} ${line}${notes.length ? " " + notes.join(". ") + "." : ""}`.replace(/\s+/g, " ").trim() };
  });
}

export async function addCustomer(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { me, biz } = await requireModule("customers", "full");
    const phone = normalizePhone(str(f, "phone", 30));
    if (!phone) return { error: "Please enter a valid mobile number." };
    const birthday = str(f, "birthday", 10) || null;
    const sql = requireSql();
    await sql`INSERT INTO customers (business_id, phone, name, birthday) VALUES (${biz.id}, ${phone}, ${str(f, "name", 120)}, ${birthday})
              ON CONFLICT (business_id, phone) DO UPDATE SET name = excluded.name, birthday = coalesce(excluded.birthday, customers.birthday)`;
    revalidatePath("/app", "layout");
    logActivity(me, "customers", `Saved customer: ${str(f, "name", 120) || `+${phone}`}`);
    return { ok: true, message: "Customer saved." };
  });
}

export async function saveLoyalty(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { me, biz } = await requireModule("loyalty", "full");
    const mode = str(f, "mode") === "points" ? "points" : "stamps";
    const needed = Math.min(Math.max(int(f, "stamps_needed") || 6, 2), 20);
    const text = str(f, "reward_text", 120);
    if (mode === "stamps" && !text) return { error: "Describe the reward, for example \"Free coffee\"." };
    const per100 = Number(f.get("points_per_100"));
    const value = Number(f.get("point_value"));
    if (mode === "points" && (!(per100 > 0) || per100 > 100)) return { error: "Points per ₹100 should be between 0.1 and 100." };
    if (mode === "points" && (!(value > 0) || value > 100)) return { error: "The value of 1 point should be more than ₹0." };
    const theme = (THEMES as readonly string[]).includes(str(f, "theme")) ? str(f, "theme") : "amber";
    const sql = requireSql();
    await sql`UPDATE businesses SET loyalty_active = ${f.get("active") === "on"}, loyalty_mode = ${mode}, stamps_needed = ${needed},
              stamp_min_bill = ${int(f, "min_bill")}, reward_text = ${text}, reward_value = ${int(f, "reward_value")},
              points_per_100 = ${per100 > 0 ? Math.round(per100 * 100) / 100 : 5}, point_value = ${value > 0 ? Math.round(value * 100) / 100 : 1},
              card_theme = ${theme} WHERE id = ${biz.id}`;
    revalidatePath("/app", "layout");
    logActivity(me, "loyalty", "Changed the loyalty card");
    return { ok: true, message: f.get("active") === "on" ? "Loyalty card saved and switched on." : "Saved. The card is switched off until you tick \"Loyalty card is on\"." };
  });
}

/** Adds or removes stamps/points by hand (corrections, goodwill), never below 0. */
export async function adjustLoyalty(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { me, biz } = await requireModule("loyalty", "full");
    const delta = Math.trunc(Number(f.get("delta")));
    if (!delta || Math.abs(delta) > 100000) return { error: "Enter a number like 2 or -2." };
    const p = program(biz);
    const sql = requireSql();
    const pts = p.mode === "points" ? delta : 0;
    const st = p.mode === "points" ? 0 : delta;
    const [c] = await sql`UPDATE customers SET stamps = greatest(stamps + ${st}, 0), points = greatest(points + ${pts}, 0)
                          WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING id, name, phone, stamps, points`;
    if (!c) return { error: "Customer not found." };
    await sql`INSERT INTO loyalty_adjustments (business_id, customer_id, stamps, points, note, created_by)
              VALUES (${biz.id}, ${c.id}, ${st}, ${pts}, ${str(f, "note", 160)}, ${me.id})`;
    revalidatePath("/app", "layout");
    logActivity(me, "loyalty", `Changed ${p.mode === "points" ? "points" : "stamps"} of ${c.name || `+${c.phone}`} by ${delta > 0 ? "+" : ""}${delta}`);
    return { ok: true, message: `Done. ${progressLine({ ...p, on: true }, String(c.name || "+" + c.phone), { stamps: Number(c.stamps), points: Number(c.points) })}` };
  });
}

export async function saveCoupon(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { me, biz } = await requireModule("offers", "full");
    const id = Number(f.get("id")) || 0;
    const code = str(f, "code", 30).toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return { error: "Code should be 3 to 20 letters or numbers (- and _ are fine), like DIWALI20." };
    const kind = str(f, "kind") === "percent" ? "percent" : "flat";
    const value = int(f, "value");
    if (!value) return { error: "Enter the discount value." };
    if (kind === "percent" && value > 100) return { error: "A percent discount can't be more than 100." };
    const forWhom = Object.keys(FOR_WHOM).includes(str(f, "for_whom")) ? str(f, "for_whom") : "everyone";
    const exp = /^\d{4}-\d{2}-\d{2}$/.test(str(f, "expires_on")) ? str(f, "expires_on") : null;
    const sql = requireSql();
    const vals = { desc: str(f, "description", 160), max: kind === "percent" ? int(f, "max_discount") : 0 };
    try {
      const rows = id
        ? await sql`UPDATE coupons SET code = ${code}, description = ${vals.desc}, kind = ${kind}, value = ${value}, expires_on = ${exp},
                    min_bill = ${int(f, "min_bill")}, max_discount = ${vals.max}, max_uses = ${int(f, "max_uses")}, active = ${f.get("active") === "on"},
                    for_whom = ${forWhom}, once_per_customer = ${f.get("once_per_customer") === "on"}, show_in_app = ${f.get("show_in_app") === "on"}
                    WHERE id = ${id} AND business_id = ${biz.id} RETURNING id`
        : await sql`INSERT INTO coupons (business_id, code, description, kind, value, expires_on, min_bill, max_discount, max_uses, active, for_whom, once_per_customer, show_in_app)
                    VALUES (${biz.id}, ${code}, ${vals.desc}, ${kind}, ${value}, ${exp}, ${int(f, "min_bill")}, ${vals.max}, ${int(f, "max_uses")},
                            ${f.get("active") === "on"}, ${forWhom}, ${f.get("once_per_customer") === "on"}, ${f.get("show_in_app") === "on"}) RETURNING id`;
      if (!rows.length) return { error: "Coupon not found." };
    } catch (e) {
      if (/duplicate key/i.test((e as Error).message)) return { error: `You already have a coupon with the code ${code}.` };
      throw e;
    }
    logActivity(me, "offers", `${id ? "Changed" : "Added"} coupon ${code}`);
    revalidatePath("/app", "layout");
    redirect("/app/offers");
  });
}

export async function toggleCoupon(f: FormData) {
  const { me, biz } = await requireModule("offers", "full");
  const sql = requireSql();
  const [c] = await sql`UPDATE coupons SET active = NOT active WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING code, active`;
  if (c) logActivity(me, "offers", `Switched coupon ${c.code} ${c.active ? "on" : "off"}`);
  revalidatePath("/app", "layout");
}

export async function deleteCoupon(f: FormData) {
  const { me, biz } = await requireModule("offers", "full");
  const sql = requireSql();
  const id = Number(f.get("id"));
  await sql`UPDATE businesses SET birthday_coupon_id = CASE WHEN birthday_coupon_id = ${id} THEN NULL ELSE birthday_coupon_id END,
            winback_coupon_id = CASE WHEN winback_coupon_id = ${id} THEN NULL ELSE winback_coupon_id END,
            welcome_coupon_id = CASE WHEN welcome_coupon_id = ${id} THEN NULL ELSE welcome_coupon_id END WHERE id = ${biz.id}`;
  const [c] = await sql`DELETE FROM coupons WHERE id = ${id} AND business_id = ${biz.id} RETURNING code`;
  if (c) logActivity(me, "offers", `Deleted coupon ${c.code}`);
  revalidatePath("/app", "layout");
  redirect("/app/offers");
}

/** Which coupon the automatic WhatsApp messages hand out (birthday wish, we miss you, thank you). */
export async function saveAutoOffers(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { me, biz } = await requireModule("offers", "full");
    const sql = requireSql();
    const ids = (await sql`SELECT id FROM coupons WHERE business_id = ${biz.id}`).map((r) => Number(r.id));
    const pick = (k: string) => (ids.includes(Number(f.get(k))) ? Number(f.get(k)) : null);
    await sql`UPDATE businesses SET birthday_coupon_id = ${pick("birthday")}, winback_coupon_id = ${pick("winback")}, welcome_coupon_id = ${pick("welcome")} WHERE id = ${biz.id}`;
    revalidatePath("/app", "layout");
    logActivity(me, "offers", "Changed the automatic offers");
    return { ok: true, message: "Automatic offers saved." };
  });
}

export async function resolveFeedback(f: FormData) {
  const { me, biz } = await requireModule("reviews", "full");
  const sql = requireSql();
  const [r] = await sql`UPDATE feedback SET resolved = true WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING name, rating`;
  if (r) logActivity(me, "reviews", `Marked feedback handled: ${r.rating} star from ${r.name || "a customer"}`);
  revalidatePath("/app", "layout");
}

export async function saveSettings(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { me, biz } = await requireOwner("settings");
    const name = str(f, "name", 160);
    if (!name) return { error: "Business name can't be empty." };
    const url = googleReviewUrl(str(f, "google_review_url", 500));
    if (url === null) return { error: "Paste the Google review link (starts with https://) or your Google Place ID (starts with ChIJ)." };
    const waIn = str(f, "review_whatsapp", 30);
    const wa = waIn ? normalizePhone(waIn) : "";
    if (waIn && !wa) return { error: "Enter the WhatsApp number with country code, e.g. 91 98765 43210." };
    const sql = requireSql();
    await sql`UPDATE businesses SET name = ${name}, city = ${str(f, "city", 80)}, google_review_url = ${url}, review_whatsapp = ${wa},
              setup_qr_printed = ${f.get("setup_qr_printed") === "on"} WHERE id = ${biz.id}`;
    revalidatePath("/app", "layout");
    logActivity(me, "settings", "Changed business settings");
    return { ok: true, message: "Settings saved." };
  });
}
