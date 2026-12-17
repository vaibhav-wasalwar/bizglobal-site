"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireModule } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { EXPENSE_CATS } from "@/lib/accounts";
import type { ActionState } from "../actions";

export async function saveExpense(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("accounts", "full");
  const date = String(f.get("date") || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Pick a date." };
  const category = EXPENSE_CATS.includes(String(f.get("category"))) ? String(f.get("category")) : "Other";
  const amount = Math.round((Number(f.get("amount")) || 0) * 100) / 100;
  if (!(amount > 0)) return { error: "Enter the amount you paid." };
  const gst = Math.max(0, Math.round((Number(f.get("gst_amount")) || 0) * 100) / 100);
  if (gst > amount) return { error: "GST can't be more than the amount paid." };
  const mode = ["cash", "upi", "bank", "card"].includes(String(f.get("payment_mode"))) ? String(f.get("payment_mode")) : "cash";
  const vendor = String(f.get("vendor") || "").trim().slice(0, 120), note = String(f.get("note") || "").trim().slice(0, 300);
  const id = Number(f.get("id")) || 0;
  const sql = requireSql();
  if (id) {
    await sql`UPDATE expenses SET date = ${date}::date, category = ${category}, vendor = ${vendor}, amount = ${amount}, gst_amount = ${gst},
              payment_mode = ${mode}, note = ${note} WHERE id = ${id} AND business_id = ${biz.id}`;
    logActivity(me, "accounts", `Changed an expense: ${category} ₹${amount}`);
    revalidatePath("/app", "layout");
    redirect(`/app/accounts?tab=expenses&month=${date.slice(0, 7)}`);
  }
  await sql`INSERT INTO expenses (business_id, date, category, vendor, amount, gst_amount, payment_mode, note)
            VALUES (${biz.id}, ${date}::date, ${category}, ${vendor}, ${amount}, ${gst}, ${mode}, ${note})`;
  revalidatePath("/app", "layout");
  logActivity(me, "accounts", `Added expense: ${category} ₹${amount}`);
  return { ok: true, message: "Expense saved." };
}

export async function deleteExpense(f: FormData) {
  const { me, biz } = await requireModule("accounts", "full");
  const [x] = await requireSql()`DELETE FROM expenses WHERE id = ${Number(f.get("id"))} AND business_id = ${biz.id} RETURNING category, amount`;
  if (x) logActivity(me, "accounts", `Deleted expense: ${x.category} ₹${Number(x.amount)}`);
  revalidatePath("/app", "layout");
}
