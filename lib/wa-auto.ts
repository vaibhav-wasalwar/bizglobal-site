import { requireSql } from "./db";
import { planLock } from "./plan-lock";
import { connected, fill, sendTemplate, firstName } from "./wa";

type Kind = "thanks" | "birthday" | "lapsed";
const GAP: Record<Kind, string> = { thanks: "7 days", birthday: "300 days", lapsed: "40 days" };

/** Sends one automatic message if the business has Cloud API connected and that automation turned on. Never throws. */
export async function autoMessage(bizId: number, customerId: number, kind: Kind) {
  try {
    const sql = requireSql();
    const [b] = await sql`SELECT status, trial_ends_on::text AS trial_ends_on FROM businesses WHERE id = ${bizId}`;
    if (!b || planLock(b)) return;
    const [s] = await sql`SELECT * FROM wa_settings WHERE business_id = ${bizId}`;
    if (!connected(s as never)) return;
    const tplId = kind === "thanks" ? s.auto_thanks : kind === "birthday" ? s.auto_birthday : s.auto_lapsed;
    if (!tplId) return;
    const [t] = await sql`SELECT * FROM wa_templates WHERE id = ${tplId} AND business_id = ${bizId}`;
    if (!t || !t.meta_name) return;
    const [c] = await sql`SELECT id, name, phone FROM customers WHERE id = ${customerId} AND business_id = ${bizId}`;
    if (!c) return;
    const [recent] = await sql`SELECT 1 FROM wa_messages WHERE customer_id = ${customerId} AND kind = ${kind}
                               AND created_at > now() - ${GAP[kind]}::interval AND status <> 'failed' LIMIT 1`;
    if (recent) return;
    // The coupon picked in Offers > Automatic offers goes in as {{2}} when the template has one.
    const col = kind === "thanks" ? "welcome_coupon_id" : kind === "birthday" ? "birthday_coupon_id" : "winback_coupon_id";
    const [cp] = /\{\{2\}\}/.test(String(t.body))
      ? await sql`SELECT co.code FROM businesses b JOIN coupons co ON co.id = (to_jsonb(b) ->> ${col})::bigint AND co.active WHERE b.id = ${bizId}`
      : [];
    const extra = /\{\{2\}\}/.test(String(t.body)) ? [String(cp?.code || "-")] : [];
    const body = fill(String(t.body), String(c.name), extra);
    try {
      const metaId = await sendTemplate(s as never, String(c.phone), String(t.meta_name), String(t.language), [firstName(String(c.name)), ...extra]);
      await sql`INSERT INTO wa_messages (business_id, customer_id, phone, body, kind, status, meta_id) VALUES (${bizId}, ${customerId}, ${c.phone}, ${body}, ${kind}, 'sent', ${metaId})`;
    } catch (e) {
      await sql`INSERT INTO wa_messages (business_id, customer_id, phone, body, kind, status, error) VALUES (${bizId}, ${customerId}, ${c.phone}, ${body}, ${kind}, 'failed', ${(e as Error).message.slice(0, 300)})`;
    }
  } catch (e) {
    console.error("[wa auto]", (e as Error).message);
  }
}

/** Daily: birthday wishes and "we miss you" messages for every connected business. */
export async function dailyAutomations() {
  const sql = requireSql();
  const list = await sql`SELECT business_id, auto_birthday, auto_lapsed FROM wa_settings WHERE phone_number_id <> '' AND access_token IS NOT NULL`;
  let sent = 0;
  for (const s of list) {
    if (s.auto_birthday) {
      const bdays = await sql`SELECT id FROM customers WHERE business_id = ${s.business_id}
        AND to_char(birthday, 'MM-DD') = to_char(now() AT TIME ZONE 'Asia/Kolkata', 'MM-DD')`;
      for (const c of bdays) { await autoMessage(Number(s.business_id), Number(c.id), "birthday"); sent++; }
    }
    if (s.auto_lapsed) {
      const lapsed = await sql`SELECT c.id FROM customers c JOIN visits v ON v.customer_id = c.id WHERE c.business_id = ${s.business_id}
        GROUP BY c.id HAVING count(v.id) >= 2 AND max(v.created_at) BETWEEN now() - interval '46 days' AND now() - interval '45 days'`;
      for (const c of lapsed) { await autoMessage(Number(s.business_id), Number(c.id), "lapsed"); sent++; }
    }
  }
  return sent;
}
