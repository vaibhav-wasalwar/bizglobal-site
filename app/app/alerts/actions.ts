"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireBusiness, todayIST } from "@/lib/biz";

export async function addReminder(f: FormData) {
  const { me, biz } = await requireBusiness();
  const text = String(f.get("text") ?? "").trim().slice(0, 200);
  const raw = String(f.get("due_on") ?? "");
  const due = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : todayIST();
  if (!text) return;
  await requireSql()`INSERT INTO reminders (business_id, text, due_on, created_by) VALUES (${biz.id}, ${text}, ${due}, ${me.id})`;
  revalidatePath("/app", "layout");
}
export async function toggleReminder(f: FormData) {
  const { biz } = await requireBusiness();
  await requireSql()`UPDATE reminders SET done = NOT done WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  revalidatePath("/app", "layout");
}
export async function deleteReminder(f: FormData) {
  const { biz } = await requireBusiness();
  await requireSql()`DELETE FROM reminders WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id}`;
  revalidatePath("/app", "layout");
}
