"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireBusiness } from "@/lib/biz";
import { normalizePhone } from "@/lib/users";
import type { ActionState } from "../actions";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function saveStaff(_: ActionState, f: FormData): Promise<ActionState> {
  const { biz } = await requireBusiness();
  const name = str(f, "name", 80);
  if (!name) return { error: "Name is required." };
  const phoneRaw = str(f, "phone", 30);
  const phone = phoneRaw ? normalizePhone(phoneRaw) : "";
  if (phoneRaw && !phone) return { error: "That mobile number doesn't look right." };
  const salary = Math.max(0, Math.round(Number(f.get("monthly_salary")) || 0));
  const id = Number(f.get("id")) || 0;
  const active = f.get("active") === "on";
  const sql = requireSql();
  if (id) {
    await sql`UPDATE staff SET name = ${name}, phone = ${phone}, role = ${str(f, "role", 80)}, monthly_salary = ${salary}, active = ${active}
              WHERE id = ${id} AND business_id = ${biz.id}`;
    revalidatePath("/app", "layout");
    redirect("/app/staff");
  }
  await sql`INSERT INTO staff (business_id, name, phone, role, monthly_salary, active) VALUES (${biz.id}, ${name}, ${phone}, ${str(f, "role", 80)}, ${salary}, ${active})`;
  revalidatePath("/app", "layout");
  return { ok: true, message: `${name} added.` };
}

export async function markAttendance(f: FormData) {
  const { biz } = await requireBusiness();
  const status = str(f, "status", 10);
  const date = str(f, "date", 10);
  if (!["present", "absent", "half", "leave"].includes(status) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const now = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(11, 16);
  const checkIn = status === "present" || status === "half" ? now : null;
  await requireSql()`INSERT INTO attendance (business_id, staff_id, date, status, check_in)
    SELECT ${biz.id}, id, ${date}::date, ${status}, ${checkIn} FROM staff WHERE id = ${Number(f.get("staff_id"))} AND business_id = ${biz.id}
    ON CONFLICT (staff_id, date) DO UPDATE SET status = excluded.status, check_in = coalesce(attendance.check_in, excluded.check_in)`;
  revalidatePath("/app", "layout");
}
