import { requireSql } from "./db";

export const AUDIENCES = [
  { key: "all", label: "Everyone" },
  { key: "regular", label: "Regulars (5+ visits, came in last 45 days)" },
  { key: "active", label: "Active (came in last 45 days)" },
  { key: "lapsed", label: "Lapsed (no visit for 45+ days)" },
  { key: "new", label: "New (1 visit or less)" },
  { key: "birthday_month", label: "Birthday this month" },
  { key: "not_reviewed", label: "Haven't left a review yet" },
] as const;

export type Recipient = { id: number; name: string; phone: string };

/** Customers in an audience, worked out from their visits, birthday and feedback. */
export async function audience(bizId: number, key: string): Promise<Recipient[]> {
  const sql = requireSql();
  const rows = await sql`
    WITH s AS (
      SELECT c.id, c.name, c.phone, c.birthday,
             count(v.id) AS visits, max(v.created_at) AS last_visit,
             EXISTS (SELECT 1 FROM feedback f WHERE f.business_id = c.business_id AND f.customer_id = c.id) AS reviewed
      FROM customers c LEFT JOIN visits v ON v.customer_id = c.id
      WHERE c.business_id = ${bizId} GROUP BY c.id)
    SELECT id, name, phone FROM s WHERE
      CASE ${key}
        WHEN 'all' THEN true
        WHEN 'regular' THEN visits >= 5 AND last_visit > now() - interval '45 days'
        WHEN 'active' THEN last_visit > now() - interval '45 days'
        WHEN 'lapsed' THEN visits > 0 AND last_visit <= now() - interval '45 days'
        WHEN 'new' THEN visits <= 1
        WHEN 'birthday_month' THEN extract(month FROM birthday) = extract(month FROM now() AT TIME ZONE 'Asia/Kolkata')
        WHEN 'not_reviewed' THEN NOT reviewed
        ELSE false END
    ORDER BY name, phone LIMIT 5000`;
  return rows.map((r) => ({ id: Number(r.id), name: String(r.name || ""), phone: String(r.phone) }));
}

export const firstName = (n: string) => (n || "").trim().split(/\s+/)[0] || "there";

/** Fills {{1}} with the first name and {{2}}, {{3}}… with the extra values. */
export function fill(body: string, name: string, extra: string[]) {
  return body.replace(/\{\{(\d+)\}\}/g, (_, d) => (d === "1" ? firstName(name) : extra[Number(d) - 2] ?? ""));
}

export const waLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

type Settings = { phone_number_id: string; access_token: string | null };
export const connected = (s?: Settings | null) => !!(s && s.phone_number_id && s.access_token);

/** Sends an approved template through the WhatsApp Cloud API (Meta). Needs the business's own phone number ID and token. */
export async function sendTemplate(s: Settings, to: string, metaName: string, lang: string, params: string[]) {
  const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(s.phone_number_id)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${s.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to, type: "template",
      template: { name: metaName, language: { code: lang || "en" }, components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `WhatsApp API error ${res.status}`);
  return String(data?.messages?.[0]?.id || "");
}

/** Ready-made message ideas, used by "Draft for me". */
export function draft(goal: string) {
  const g = goal.toLowerCase();
  if (/birthday|bday/.test(g)) return "Hi {{1}}, happy birthday from all of us! 🎂 Drop in this week and enjoy a special treat on us.";
  if (/miss|lapsed|back|return/.test(g)) return "Hi {{1}}, we haven't seen you in a while and we miss you! Come back this week and get {{2}} on your next visit.";
  if (/thank/.test(g)) return "Hi {{1}}, thank you for visiting us today! We'd love to see you again soon.";
  if (/review|google/.test(g)) return "Hi {{1}}, thanks for coming in! If you enjoyed it, a quick Google review would mean a lot to us: {{2}}";
  if (/diwali|holi|festival|eid|christmas|new year/.test(g)) return `Hi {{1}}, ${goal.trim()} greetings! 🎉 Celebrate with us and get {{2}} this week. See you soon!`;
  return `Hi {{1}}, ${goal.trim() ? goal.trim().replace(/\.$/, "") + "." : "we have something special for you this week."} Use code {{2}} on your next visit. See you soon!`;
}
