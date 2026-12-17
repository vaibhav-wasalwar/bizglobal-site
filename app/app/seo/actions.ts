"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireModule } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { generate } from "@/lib/seo";
import type { ActionState } from "../actions";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function addKeyword(f: FormData) {
  const { me, biz } = await requireModule("seo", "full");
  const kws = str(f, "keyword", 400).toLowerCase().split(",").map((k) => k.trim().slice(0, 60)).filter(Boolean).slice(0, 20);
  const sql = requireSql();
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM keywords WHERE business_id = ${biz.id}`;
  for (const k of kws.slice(0, Math.max(0, 50 - n))) await sql`INSERT INTO keywords (business_id, keyword) VALUES (${biz.id}, ${k}) ON CONFLICT DO NOTHING`;
  if (kws.length) logActivity(me, "seo", `Added keywords: ${kws.join(", ")}`);
  revalidatePath("/app", "layout");
}
export async function deleteKeyword(f: FormData) {
  const { me, biz } = await requireModule("seo", "full");
  const [k] = await requireSql()`DELETE FROM keywords WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING keyword`;
  if (k) logActivity(me, "seo", `Deleted keyword: ${k.keyword}`);
  revalidatePath("/app", "layout");
}

export async function saveProfile(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("seo", "full");
  if (me.role !== "owner") return { error: "Only the owner can change this." };
  await requireSql()`UPDATE businesses SET category = ${str(f, "category", 80)}, description = ${str(f, "description", 750)} WHERE id = ${biz.id}`;
  revalidatePath("/app", "layout");
  logActivity(me, "seo", "Changed the business description");
  return { ok: true, message: "Saved." };
}

export async function generateContent(f: FormData) {
  const { biz } = await requireModule("seo", "full");
  const kind = ["google_post", "faq", "description"].includes(str(f, "kind")) ? str(f, "kind") : "google_post";
  const sql = requireSql();
  const [b] = await sql`SELECT name, city, phone, address, category, description FROM businesses WHERE id = ${biz.id}`;
  const kws = (await sql`SELECT keyword FROM keywords WHERE business_id = ${biz.id} ORDER BY id`).map((k) => String(k.keyword));
  const text = generate(kind, b as never, kws, str(f, "topic", 120));
  redirect(`/app/seo?kind=${kind}&topic=${encodeURIComponent(str(f, "topic", 120))}&text=${encodeURIComponent(text)}`);
}

export async function saveContent(f: FormData) {
  const { me, biz } = await requireModule("seo", "full");
  const kind = ["google_post", "faq", "description"].includes(str(f, "kind")) ? str(f, "kind") : "google_post";
  const body = str(f, "body", 4000);
  if (!body) return;
  await requireSql()`INSERT INTO seo_content (business_id, kind, title, body) VALUES (${biz.id}, ${kind}, ${str(f, "title", 120)}, ${body})`;
  logActivity(me, "seo", "Saved written content");
  revalidatePath("/app", "layout");
  redirect("/app/seo");
}
export async function deleteContent(f: FormData) {
  const { me, biz } = await requireModule("seo", "full");
  await requireSql()`DELETE FROM seo_content WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  logActivity(me, "seo", "Deleted saved content");
  revalidatePath("/app", "layout");
}

/** Puts a written description straight into the business profile (shown on BizGlobal and ready to copy to Google). */
export async function applyDescription(f: FormData) {
  const { me, biz } = await requireModule("seo", "full");
  if (me.role !== "owner") redirect("/app/seo");
  const body = str(f, "body", 750);
  if (body) await requireSql()`UPDATE businesses SET description = ${body} WHERE id = ${biz.id}`;
  revalidatePath("/app", "layout");
  redirect("/app/seo");
}
