"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { autoMessage } from "@/lib/wa-auto";
import { requireSql } from "@/lib/db";
import { requireBusiness, todayIST } from "@/lib/biz";
import { couponDiscount, type CouponRow } from "@/lib/pos";
import { normalizePhone } from "@/lib/users";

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

/** Log a visit: creates/updates the customer, adds stamps, optionally redeems a reward or applies a coupon. */
export async function logVisit(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { me, biz } = await requireBusiness();
    const sql = requireSql();
    const phone = normalizePhone(str(f, "phone", 30));
    if (!phone) return { error: "Please enter the customer's mobile number." };
    const name = str(f, "name", 120);
    const amount = int(f, "amount");
    const stampsAdded = biz.stamps_needed > 0 ? Math.min(int(f, "stamps") || 1, 10) : 0;
    const redeem = f.get("redeem") === "on";
    const code = str(f, "coupon", 40).toUpperCase();

    const [cust] = await sql`
      INSERT INTO customers (business_id, phone, name) VALUES (${biz.id}, ${phone}, ${name})
      ON CONFLICT (business_id, phone) DO UPDATE SET name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE customers.name END
      RETURNING id, name, stamps`;

    let discount = 0;
    let redeemed = false;
    const notes: string[] = [];
    if (redeem) {
      if (biz.stamps_needed <= 0) return { error: "Set up your loyalty card first." };
      if (cust.stamps < biz.stamps_needed) return { error: `This customer has ${cust.stamps} of ${biz.stamps_needed} stamps, so the reward isn't ready yet.` };
      redeemed = true;
      discount += biz.reward_value;
      notes.push(`Reward redeemed: ${biz.reward_text || "loyalty reward"}`);
    }
    if (code) {
      const [c] = (await sql`SELECT * FROM coupons WHERE business_id = ${biz.id} AND code = ${code}`) as CouponRow[];
      const r = couponDiscount(c, amount, todayIST());
      if (r.error) return { error: r.error };
      discount += Math.round(r.off!);
      await sql`UPDATE coupons SET uses = uses + 1 WHERE id = ${c.id}`;
      notes.push(`Coupon ${code} applied`);
    }

    const newStamps = cust.stamps + stampsAdded - (redeemed ? biz.stamps_needed : 0);
    await sql`UPDATE customers SET stamps = ${newStamps}, rewards = rewards + ${redeemed ? 1 : 0} WHERE id = ${cust.id}`;
    await sql`INSERT INTO visits (business_id, customer_id, amount, stamps_added, reward_redeemed, discount, coupon_code, created_by)
              VALUES (${biz.id}, ${cust.id}, ${amount}, ${stampsAdded}, ${redeemed}, ${discount}, ${code || null}, ${me.id})`;
    after(() => autoMessage(biz.id, Number(cust.id), "thanks"));
    revalidatePath("/app", "layout");
    const who = cust.name || name || `+${phone}`;
    const stampMsg = biz.stamps_needed > 0
      ? newStamps >= biz.stamps_needed ? ` ${who} now has ${newStamps} stamps — reward ready next visit!` : ` ${who} has ${newStamps} of ${biz.stamps_needed} stamps.`
      : "";
    return { ok: true, message: `Visit logged.${discount ? ` Discount ₹${discount}.` : ""}${stampMsg}${notes.length ? " " + notes.join(". ") + "." : ""}` };
  });
}

export async function addCustomer(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { biz } = await requireBusiness();
    const phone = normalizePhone(str(f, "phone", 30));
    if (!phone) return { error: "Please enter a valid mobile number." };
    const birthday = str(f, "birthday", 10) || null;
    const sql = requireSql();
    await sql`INSERT INTO customers (business_id, phone, name, birthday) VALUES (${biz.id}, ${phone}, ${str(f, "name", 120)}, ${birthday})
              ON CONFLICT (business_id, phone) DO UPDATE SET name = excluded.name, birthday = coalesce(excluded.birthday, customers.birthday)`;
    revalidatePath("/app", "layout");
    return { ok: true, message: "Customer saved." };
  });
}

export async function saveLoyalty(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { biz } = await requireBusiness();
    const needed = int(f, "stamps_needed");
    if (needed < 2 || needed > 30) return { error: "Stamps needed should be between 2 and 30." };
    const text = str(f, "reward_text", 120);
    if (!text) return { error: "Describe the reward, for example \"Free coffee\"." };
    const sql = requireSql();
    await sql`UPDATE businesses SET stamps_needed = ${needed}, reward_text = ${text}, reward_value = ${int(f, "reward_value")} WHERE id = ${biz.id}`;
    revalidatePath("/app", "layout");
    return { ok: true, message: "Loyalty card saved." };
  });
}

export async function createCoupon(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { biz } = await requireBusiness();
    const code = str(f, "code", 30).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length < 3) return { error: "Coupon code needs at least 3 letters or numbers." };
    const kind = str(f, "kind") === "percent" ? "percent" : "flat";
    const value = int(f, "value");
    if (!value || (kind === "percent" && value > 100)) return { error: "Enter a valid discount." };
    const sql = requireSql();
    const [row] = await sql`INSERT INTO coupons (business_id, code, description, kind, value, expires_on, min_bill, max_discount, max_uses)
                            VALUES (${biz.id}, ${code}, ${str(f, "description", 160)}, ${kind}, ${value}, ${str(f, "expires_on", 10) || null},
                                    ${int(f, "min_bill")}, ${kind === "percent" ? int(f, "max_discount") : 0}, ${int(f, "max_uses")})
                            ON CONFLICT (business_id, code) DO NOTHING RETURNING id`;
    if (!row) return { error: `You already have a coupon called ${code}.` };
    revalidatePath("/app", "layout");
    return { ok: true, message: `Coupon ${code} created.` };
  });
}

export async function toggleCoupon(f: FormData) {
  const { biz } = await requireBusiness();
  const sql = requireSql();
  await sql`UPDATE coupons SET active = NOT active WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  revalidatePath("/app", "layout");
}

export async function resolveFeedback(f: FormData) {
  const { biz } = await requireBusiness();
  const sql = requireSql();
  await sql`UPDATE feedback SET resolved = true WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  revalidatePath("/app", "layout");
}

export async function saveSettings(_: ActionState, f: FormData): Promise<ActionState> {
  return wrap(async () => {
    const { me, biz } = await requireBusiness();
    if (me.role !== "owner") return { error: "Only the owner can change business settings." };
    const name = str(f, "name", 160);
    if (!name) return { error: "Business name can't be empty." };
    const url = str(f, "google_review_url", 500);
    if (url && !/^https:\/\//.test(url)) return { error: "The Google review link should start with https://" };
    const sql = requireSql();
    await sql`UPDATE businesses SET name = ${name}, city = ${str(f, "city", 80)}, google_review_url = ${url},
              setup_qr_printed = ${f.get("setup_qr_printed") === "on"} WHERE id = ${biz.id}`;
    revalidatePath("/app", "layout");
    return { ok: true, message: "Settings saved." };
  });
}
