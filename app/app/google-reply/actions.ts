"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireBusiness } from "@/lib/biz";
import { suggestReply, templateReply } from "@/lib/google";
import type { ActionState } from "../actions";

const str = (f: FormData, k: string, max = 1000) => String(f.get(k) ?? "").trim().slice(0, max);

async function settings(bizId: number) {
  const sql = requireSql();
  await sql`INSERT INTO google_settings (business_id) VALUES (${bizId}) ON CONFLICT DO NOTHING`;
  const [s] = await sql`SELECT * FROM google_settings WHERE business_id = ${bizId}`;
  return s as { auto_reply: boolean; reply_5: string; reply_4: string; reply_3: string; reply_low: string };
}

export async function saveReplySettings(_: ActionState, f: FormData): Promise<ActionState> {
  const { biz } = await requireBusiness();
  await settings(biz.id);
  await requireSql()`UPDATE google_settings SET auto_reply = ${f.get("auto_reply") === "on"}, reply_5 = ${str(f, "reply_5")}, reply_4 = ${str(f, "reply_4")},
    reply_3 = ${str(f, "reply_3")}, reply_low = ${str(f, "reply_low")} WHERE business_id = ${biz.id}`;
  revalidatePath("/app", "layout");
  return { ok: true, message: "Reply templates saved." };
}

/** Add a review you copied from Google. With auto-reply on, the reply is written straight away from your template. */
export async function addReview(_: ActionState, f: FormData): Promise<ActionState> {
  const { biz } = await requireBusiness();
  const rating = Math.floor(Number(f.get("rating")));
  if (!(rating >= 1 && rating <= 5)) return { error: "Pick the star rating." };
  const name = str(f, "reviewer", 80), comment = str(f, "comment", 2000);
  const s = await settings(biz.id);
  let reply = "", source: string | null = null;
  if (s.auto_reply) {
    reply = templateReply(s, rating, name);
    if (reply) source = "auto";
  }
  await requireSql()`INSERT INTO google_reviews (business_id, reviewer, rating, comment, reply, reply_source) VALUES (${biz.id}, ${name}, ${rating}, ${comment}, ${reply}, ${source})`;
  revalidatePath("/app", "layout");
  return { ok: true, message: reply ? "Review added and a reply written. Copy it to Google." : "Review added. Write or suggest a reply below." };
}

export async function suggest(f: FormData) {
  const { biz } = await requireBusiness();
  const sql = requireSql();
  const [r] = await sql`SELECT * FROM google_reviews WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  if (!r) return;
  const s = await settings(biz.id);
  const text = templateReply(s, Number(r.rating), String(r.reviewer)) || suggestReply(Number(r.rating), String(r.reviewer), String(r.comment), biz.name);
  await sql`UPDATE google_reviews SET reply = ${text}, reply_source = 'auto' WHERE id = ${r.id}`;
  revalidatePath("/app", "layout");
}

export async function saveReply(f: FormData) {
  const { biz } = await requireBusiness();
  await requireSql()`UPDATE google_reviews SET reply = ${str(f, "reply", 2000)}, reply_source = 'manual' WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  revalidatePath("/app", "layout");
}

export async function deleteReview(f: FormData) {
  const { biz } = await requireBusiness();
  await requireSql()`DELETE FROM google_reviews WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  revalidatePath("/app", "layout");
}
