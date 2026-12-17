"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireModule } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { AUDIENCES, audience, connected, draft, fill, firstName, sendTemplate } from "@/lib/wa";
import type { ActionState } from "../actions";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function saveTemplate(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("whatsapp", "full");
  const title = str(f, "title", 80), body = str(f, "body", 1000);
  if (!title || !body) return { error: "Give the template a title and a message." };
  const meta = str(f, "meta_name", 80).toLowerCase();
  if (meta && !/^[a-z0-9_]+$/.test(meta)) return { error: "Meta template names use only lowercase letters, numbers and _." };
  const lang = str(f, "language", 10) || "en";
  const id = Number(f.get("id")) || 0;
  const sql = requireSql();
  if (id) await sql`UPDATE wa_templates SET title = ${title}, body = ${body}, meta_name = ${meta}, language = ${lang} WHERE id = ${id} AND business_id = ${biz.id}`;
  else await sql`INSERT INTO wa_templates (business_id, title, body, meta_name, language) VALUES (${biz.id}, ${title}, ${body}, ${meta}, ${lang})`;
  revalidatePath("/app", "layout");
  logActivity(me, "whatsapp", `Saved template: ${title}`);
  if (id) redirect("/app/whatsapp?tab=templates");
  return { ok: true, message: "Template saved." };
}

export async function deleteTemplate(f: FormData) {
  const { me, biz } = await requireModule("whatsapp", "full");
  const [t] = await requireSql()`DELETE FROM wa_templates WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING title`;
  if (t) logActivity(me, "whatsapp", `Deleted template: ${t.title}`);
  revalidatePath("/app", "layout");
}

const STARTERS = [
  ["Birthday wish", "birthday_wish", "Hi {{1}}, happy birthday from all of us! 🎂 Enjoy a special treat on your next visit with code {{2}}."],
  ["We miss you", "we_miss_you", "Hi {{1}}, we haven't seen you in a while and we miss you! Come back this week and use code {{2}} on your visit."],
  ["Thank you", "thank_you_visit", "Hi {{1}}, thank you for visiting us today! We'd love to see you again soon."],
  ["Festival offer", "festival_offer", "Hi {{1}}, festive greetings! 🎉 Celebrate with us this week and get {{2}}. See you soon!"],
  ["Review request", "review_request", "Hi {{1}}, thanks for coming in! If you enjoyed it, a quick Google review would mean a lot to us: {{2}}"],
];

/** Adds ready-made templates (skips any title the business already has). */
export async function addStarters() {
  const { me, biz } = await requireModule("whatsapp", "full");
  const sql = requireSql();
  for (const [title, , body] of STARTERS)
    await sql`INSERT INTO wa_templates (business_id, title, body) SELECT ${biz.id}, ${title}, ${body}
              WHERE NOT EXISTS (SELECT 1 FROM wa_templates WHERE business_id = ${biz.id} AND title = ${title})`;
  logActivity(me, "whatsapp", "Added the ready-made templates");
  revalidatePath("/app", "layout");
  redirect("/app/whatsapp?tab=templates");
}

export async function draftTemplate(f: FormData) {
  await requireModule("whatsapp", "full");
  const goal = str(f, "goal", 200);
  redirect(`/app/whatsapp?tab=templates&draft=${encodeURIComponent(draft(goal))}&goal=${encodeURIComponent(goal)}`);
}

export async function sendBroadcast(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("whatsapp", "full");
  const sql = requireSql();
  const [t] = await sql`SELECT * FROM wa_templates WHERE id = ${Number(f.get("template_id"))} AND business_id = ${biz.id}`;
  if (!t) return { error: "Pick a message template first." };
  const aud = str(f, "audience", 30);
  if (!AUDIENCES.some((a) => a.key === aud)) return { error: "Pick who to send it to." };
  const extra = [str(f, "extra2", 100), str(f, "extra3", 100)];
  const people = await audience(biz.id, aud);
  if (!people.length) return { error: "Nobody is in that group yet." };
  const [s] = await sql`SELECT * FROM wa_settings WHERE business_id = ${biz.id}`;
  const cloud = connected(s as never) && !!t.meta_name;
  const [b] = await sql`INSERT INTO broadcasts (business_id, template_id, audience, body, total, mode)
    VALUES (${biz.id}, ${t.id}, ${aud}, ${t.body}, ${people.length}, ${cloud ? "cloud" : "links"}) RETURNING id`;
  const rows = people.map((p) => ({ customer_id: p.id, phone: p.phone, body: fill(String(t.body), p.name, extra), name: p.name }));
  await sql`INSERT INTO wa_messages (business_id, broadcast_id, customer_id, phone, body, kind, status)
    SELECT ${biz.id}, ${b.id}, x.customer_id, x.phone, x.body, 'broadcast', ${cloud ? "queued" : "pending"}
    FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(customer_id bigint, phone text, body text)`;
  if (cloud) {
    // Send in the background, one message every 250 ms, through the business's own WhatsApp Cloud API number.
    after(async () => {
      const msgs = await sql`SELECT m.id, m.phone, c.name FROM wa_messages m LEFT JOIN customers c ON c.id = m.customer_id WHERE m.broadcast_id = ${b.id} ORDER BY m.id`;
      for (const m of msgs) {
        try {
          const metaId = await sendTemplate(s as never, String(m.phone), String(t.meta_name), String(t.language), [firstName(String(m.name || "")), ...extra.filter(Boolean)]);
          await sql`UPDATE wa_messages SET status = 'sent', meta_id = ${metaId} WHERE id = ${m.id}`;
          await sql`UPDATE broadcasts SET sent = sent + 1 WHERE id = ${b.id}`;
        } catch (e) {
          await sql`UPDATE wa_messages SET status = 'failed', error = ${(e as Error).message.slice(0, 300)} WHERE id = ${m.id}`;
          await sql`UPDATE broadcasts SET failed = failed + 1 WHERE id = ${b.id}`;
        }
        await new Promise((r) => setTimeout(r, 250));
      }
    });
  }
  revalidatePath("/app", "layout");
  logActivity(me, "whatsapp", `Sent "${t.title}" to ${people.length} customer${people.length === 1 ? "" : "s"}`);
  redirect(`/app/whatsapp?b=${b.id}`);
}

export async function saveAuto(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("whatsapp", "full");
  const pick = (k: string) => (f.get(`${k}_on`) === "on" ? Number(f.get(k)) || null : null);
  await requireSql()`INSERT INTO wa_settings (business_id, auto_birthday, auto_lapsed, auto_thanks)
    VALUES (${biz.id}, ${pick("auto_birthday")}, ${pick("auto_lapsed")}, ${pick("auto_thanks")})
    ON CONFLICT (business_id) DO UPDATE SET auto_birthday = excluded.auto_birthday, auto_lapsed = excluded.auto_lapsed, auto_thanks = excluded.auto_thanks`;
  revalidatePath("/app", "layout");
  logActivity(me, "whatsapp", "Changed the automatic messages");
  return { ok: true, message: "Automatic messages saved." };
}

export async function saveConnection(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("whatsapp", "full");
  if (me.role !== "owner") return { error: "Only the owner can connect WhatsApp." };
  const sql = requireSql();
  if (f.get("disconnect")) {
    await sql`UPDATE wa_settings SET phone_number_id = '', access_token = NULL, waba_id = '' WHERE business_id = ${biz.id}`;
    revalidatePath("/app", "layout");
    logActivity(me, "whatsapp", "Disconnected WhatsApp");
    return { ok: true, message: "WhatsApp disconnected." };
  }
  const pid = str(f, "phone_number_id", 40).replace(/\D/g, "");
  const token = str(f, "access_token", 1000);
  if (!pid) return { error: "Enter your Phone number ID from Meta." };
  const [old] = await sql`SELECT access_token FROM wa_settings WHERE business_id = ${biz.id}`;
  const keep = token.startsWith("••••") ? old?.access_token : token;
  if (!keep) return { error: "Enter your permanent access token." };
  await sql`INSERT INTO wa_settings (business_id, phone_number_id, access_token, waba_id) VALUES (${biz.id}, ${pid}, ${keep}, ${str(f, "waba_id", 40)})
    ON CONFLICT (business_id) DO UPDATE SET phone_number_id = excluded.phone_number_id, access_token = excluded.access_token, waba_id = excluded.waba_id`;
  revalidatePath("/app", "layout");
  logActivity(me, "whatsapp", "Connected WhatsApp");
  return { ok: true, message: "WhatsApp connected. Broadcasts with a Meta template name now send automatically." };
}
