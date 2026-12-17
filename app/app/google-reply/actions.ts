"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireModule } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { redirect } from "next/navigation";
import { ensureReplyColumns, gbpConfigured, listLocations, postReply, replyBiz, replyFor, syncReviews, type ReplySettings } from "@/lib/gbp";
import { writeOwnerReply } from "@/lib/reply-ai";
import type { ActionState } from "../actions";

const str = (f: FormData, k: string, max = 1000) => String(f.get(k) ?? "").trim().slice(0, max);

async function settings(bizId: number) {
  const sql = requireSql();
  await ensureReplyColumns();
  await sql`INSERT INTO google_settings (business_id) VALUES (${bizId}) ON CONFLICT DO NOTHING`;
  const [s] = await sql`SELECT * FROM google_settings WHERE business_id = ${bizId}`;
  return s as ReplySettings;
}

export async function saveReplySettings(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("google", "full");
  await settings(biz.id);
  const style = f.get("reply_style") === "template" ? "template" : "ai";
  await requireSql()`UPDATE google_settings SET auto_reply = ${f.get("auto_reply") === "on"}, reply_style = ${style}, auto_low = ${f.get("auto_low") === "on"},
    reply_5 = ${str(f, "reply_5")}, reply_4 = ${str(f, "reply_4")}, reply_3 = ${str(f, "reply_3")}, reply_low = ${str(f, "reply_low")} WHERE business_id = ${biz.id}`;
  revalidatePath("/app", "layout");
  logActivity(me, "google", "Changed the auto-reply settings");
  return { ok: true, message: "Auto-reply settings saved." };
}

/** Add a review you copied from Google. With auto-reply on, the reply is written straight away (AI or your template). */
export async function addReview(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("google", "full");
  const rating = Math.floor(Number(f.get("rating")));
  if (!(rating >= 1 && rating <= 5)) return { error: "Pick the star rating." };
  const name = str(f, "reviewer", 80), comment = str(f, "comment", 2000);
  const s = await settings(biz.id);
  let reply = "", source: string | null = null;
  if (s.auto_reply) {
    reply = (await replyFor(s, await replyBiz(biz.id), { rating, reviewer: name, comment })).text;
    if (reply) source = "auto";
  }
  await requireSql()`INSERT INTO google_reviews (business_id, reviewer, rating, comment, reply, reply_source) VALUES (${biz.id}, ${name}, ${rating}, ${comment}, ${reply}, ${source})`;
  revalidatePath("/app", "layout");
  logActivity(me, "google", `Added a Google review: ${rating} star from ${name || "a customer"}`);
  return { ok: true, message: reply ? "Review added and a reply written. Copy it to Google." : "Review added. Write or suggest a reply below." };
}

export async function suggest(f: FormData) {
  const { biz } = await requireModule("google", "full");
  const sql = requireSql();
  const [r] = await sql`SELECT * FROM google_reviews WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  if (!r) return;
  // A fresh AI reply each press (different from the one in the box).
  const { text } = await writeOwnerReply({ biz: await replyBiz(biz.id), rating: Number(r.rating), reviewer: String(r.reviewer), comment: String(r.comment), previous: String(r.reply || "") });
  const source = r.review_id ? "draft" : "auto"; // Google-linked: not posted until the owner presses Post
  await sql`UPDATE google_reviews SET reply = ${text}, reply_source = ${source} WHERE id = ${r.id}`;
  revalidatePath("/app", "layout");
  redirect(`/app/google-reply?g=suggested#r${r.id}`);
}

export async function saveReply(f: FormData) {
  const { me, biz } = await requireModule("google", "full");
  await requireSql()`UPDATE google_reviews SET reply = ${str(f, "reply", 2000)}, reply_source = 'manual' WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  logActivity(me, "google", "Saved a review reply");
  revalidatePath("/app", "layout");
}

export async function deleteReview(f: FormData) {
  const { me, biz } = await requireModule("google", "full");
  await requireSql()`DELETE FROM google_reviews WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  logActivity(me, "google", "Deleted a review from the list");
  revalidatePath("/app", "layout");
}

/** Saves the reply and posts it on Google (synced reviews, when connected). */
export async function postToGoogle(f: FormData) {
  const { me, biz } = await requireModule("google", "full");
  const id = Number(f.get("id"));
  const text = str(f, "reply", 2000);
  if (!text) redirect("/app/google-reply?g=empty");
  let msg = "posted";
  try { await postReply(biz.id, id, text, "manual"); logActivity(me, "google", "Posted a reply on Google"); }
  catch (e) {
    console.error("[google reply]", (e as Error).message);
    await requireSql()`UPDATE google_reviews SET reply = ${text}, reply_source = 'manual' WHERE id = ${id} AND business_id = ${biz.id}`;
    msg = "postfail";
  }
  revalidatePath("/app", "layout");
  redirect(`/app/google-reply?g=${msg}`);
}

export async function syncNow() {
  const { biz } = await requireModule("google", "full");
  let msg = "synced";
  try { const r = await syncReviews(biz.id, 10); msg = `synced&n=${r.synced}&r=${r.replied}`; }
  catch (e) { console.error("[google sync]", (e as Error).message); msg = "syncfail"; }
  revalidatePath("/app", "layout");
  redirect(`/app/google-reply?g=${msg}`);
}

export async function chooseLocation(f: FormData) {
  const { me, biz } = await requireModule("google", "full");
  if (me.role !== "owner" || !gbpConfigured()) redirect("/app/google-reply");
  const sql = requireSql();
  const [s] = await sql`SELECT refresh_token FROM google_settings WHERE business_id = ${biz.id}`;
  if (!s?.refresh_token) redirect("/app/google-reply");
  // Only accept a location this Google login really manages.
  const loc = (await listLocations(String(s.refresh_token))).find((l) => l.location === str(f, "location", 200) && l.account === str(f, "account", 200));
  if (!loc) redirect("/app/google-reply?g=badloc");
  await sql`UPDATE google_settings SET account_name = ${loc.account}, location_name = ${loc.location}, location_title = ${loc.title} WHERE business_id = ${biz.id}`;
  try { await syncReviews(biz.id); } catch { /* shown on the page */ }
  revalidatePath("/app", "layout");
  logActivity(me, "google", `Chose the Google location: ${loc.title}`);
  redirect("/app/google-reply?g=located");
}

export async function disconnectGoogle() {
  const { me, biz } = await requireModule("google", "full");
  if (me.role !== "owner") redirect("/app/google-reply");
  await requireSql()`UPDATE google_settings SET refresh_token = NULL, account_name = '', location_name = '', location_title = '' WHERE business_id = ${biz.id}`;
  revalidatePath("/app", "layout");
  logActivity(me, "google", "Disconnected Google");
  redirect("/app/google-reply?g=disconnected");
}
