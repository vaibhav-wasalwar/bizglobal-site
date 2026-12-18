"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireModule, todayIST } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { normalizePhone } from "@/lib/users";
import { canEditPrivate, isDay, longDay } from "@/lib/staff";
import type { ActionState } from "../actions";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const MAX_SALARY = 10_000_000;
const DENIED = "Only the owner, or people they allow, can do this.";

/** Add a staff member, or edit details (not salary: that goes through changeSalary, so the history stays right). */
export async function saveStaff(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("staff", "full");
  const name = str(f, "name", 80), role = str(f, "role", 80);
  if (!name) return { error: "Name is required." };
  const phoneRaw = str(f, "phone", 30);
  const phone = phoneRaw ? normalizePhone(phoneRaw) : "";
  if (phoneRaw && !phone) return { error: "That mobile number doesn't look right." };
  const joined = str(f, "joined_on", 10) || null;
  if (joined && !isDay(joined)) return { error: "That joining date doesn't look right." };
  const id = Number(f.get("id")) || 0;
  const sql = requireSql();
  if (id) {
    const active = f.get("active") === "yes";
    const left = active ? null : str(f, "left_on", 10) || todayIST();
    if (left && !isDay(left)) return { error: "That leaving date doesn't look right." };
    if (left && joined && left < joined) return { error: "The leaving date is before the joining date." };
    // The mobile number opens the staff app (salary, documents), so only people who may see those can change it.
    const [old] = await sql`SELECT phone FROM staff WHERE id = ${id} AND business_id = ${biz.id}`;
    if (old && String(old.phone) !== phone && !(await canEditPrivate(me))) return { error: "Only the owner, or people who can change salaries, can change a mobile number. It opens the person's staff app." };
    await sql`UPDATE staff SET name = ${name}, phone = ${phone}, role = ${role}, joined_on = ${joined}::date, active = ${active}, left_on = ${left}::date
              WHERE id = ${id} AND business_id = ${biz.id}`;
    logActivity(me, "staff", `Changed details of ${name}${active ? "" : " (left)"}`);
    revalidatePath("/app", "layout");
    redirect(`/app/staff/${id}`);
  }
  const salary = Math.round(Number(f.get("monthly_salary")) || 0);
  if (salary < 0 || salary > MAX_SALARY) return { error: "That salary doesn't look right." };
  const pay = salary && (await canEditPrivate(me)) ? salary : 0;
  await sql`WITH s AS (
      INSERT INTO staff (business_id, name, phone, role, monthly_salary, joined_on) VALUES (${biz.id}, ${name}, ${phone}, ${role}, ${pay}, ${joined}::date)
      RETURNING id, business_id, monthly_salary)
    INSERT INTO staff_salary_history (business_id, staff_id, monthly_salary, effective_from, reason, changed_by, changed_by_name)
    SELECT business_id, id, monthly_salary, LEAST(${joined}::date, ${todayIST()}::date), 'Starting salary', ${me.id}, ${me.name || "Owner"} FROM s WHERE monthly_salary > 0`;
  revalidatePath("/app", "layout");
  logActivity(me, "staff", `Added staff: ${name}`);
  return { ok: true, message: `${name} added.` };
}

export async function markAttendance(f: FormData) {
  const { me, biz } = await requireModule("staff", "full");
  const status = str(f, "status", 10);
  const date = str(f, "date", 10);
  if (!["present", "absent", "half", "leave"].includes(status) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const now = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(11, 16);
  const checkIn = status === "present" || status === "half" ? now : null;
  const [a] = await requireSql()`INSERT INTO attendance (business_id, staff_id, date, status, check_in)
    SELECT ${biz.id}, id, ${date}::date, ${status}, ${checkIn} FROM staff WHERE id = ${Number(f.get("staff_id"))} AND business_id = ${biz.id}
    ON CONFLICT (staff_id, date) DO UPDATE SET status = excluded.status, check_in = coalesce(attendance.check_in, excluded.check_in)
    RETURNING (SELECT name FROM staff WHERE id = staff_id) AS name`;
  if (a) logActivity(me, "staff", `Marked ${a.name} ${status === "half" ? "half day" : status === "leave" ? "on leave" : status}${date === todayIST() ? "" : ` for ${longDay(date)}`}`);
  revalidatePath("/app", "layout");
}

/** staff.monthly_salary always equals the newest history row. */
const syncSalary = (sql: ReturnType<typeof requireSql>, id: number, biz: number) => sql`
  UPDATE staff s SET monthly_salary = h.monthly_salary
  FROM (SELECT monthly_salary FROM staff_salary_history WHERE staff_id = ${id} ORDER BY effective_from DESC LIMIT 1) h
  WHERE s.id = ${id} AND s.business_id = ${biz}`;

export async function changeSalary(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("staff", "full");
  if (!(await canEditPrivate(me))) return { error: DENIED };
  const id = Number(f.get("staff_id")) || 0;
  const salary = Math.round(Number(f.get("monthly_salary")) || 0);
  const from = str(f, "effective_from", 10);
  if (salary <= 0 || salary > MAX_SALARY) return { error: "Enter the new monthly salary." };
  if (!isDay(from)) return { error: "Pick the date it starts from." };
  if (from > todayIST()) return { error: "The start date can't be in the future. Add the change on the day it starts." };
  const sql = requireSql();
  const [s] = await sql`SELECT name FROM staff WHERE id = ${id} AND business_id = ${biz.id}`;
  if (!s) return { error: "Staff member not found." };
  await sql.transaction([
    // Someone with a salary but no history yet: keep their old salary as the first row.
    sql`INSERT INTO staff_salary_history (business_id, staff_id, monthly_salary, effective_from, reason)
        SELECT business_id, id, monthly_salary, (created_at AT TIME ZONE 'Asia/Kolkata')::date, 'Starting salary' FROM staff
        WHERE id = ${id} AND monthly_salary > 0 AND NOT EXISTS (SELECT 1 FROM staff_salary_history WHERE staff_id = ${id})`,
    sql`INSERT INTO staff_salary_history (business_id, staff_id, monthly_salary, effective_from, reason, changed_by, changed_by_name)
        VALUES (${biz.id}, ${id}, ${salary}, ${from}::date, ${str(f, "reason", 120)}, ${me.id}, ${me.name || "Owner"})
        ON CONFLICT (staff_id, effective_from) DO UPDATE SET monthly_salary = excluded.monthly_salary, reason = excluded.reason,
          changed_by = excluded.changed_by, changed_by_name = excluded.changed_by_name, created_at = now()`,
    syncSalary(sql, id, biz.id),
  ]);
  revalidatePath("/app", "layout");
  logActivity(me, "staff", `Changed salary of ${s.name} to ₹${salary.toLocaleString("en-IN")}`);
  return { ok: true, message: `Saved: ₹${salary.toLocaleString("en-IN")} a month from ${longDay(from)}.` };
}

/** Removes a salary entry made by mistake. The last remaining one stays. */
export async function removeSalaryEntry(f: FormData) {
  const { me, biz } = await requireModule("staff", "full");
  if (!(await canEditPrivate(me))) return;
  const id = Number(f.get("staff_id")) || 0;
  const sql = requireSql();
  await sql.transaction([
    sql`DELETE FROM staff_salary_history WHERE id = ${Number(f.get("id")) || 0} AND staff_id = ${id} AND business_id = ${biz.id}
        AND (SELECT count(*) FROM staff_salary_history WHERE staff_id = ${id}) > 1`,
    syncSalary(sql, id, biz.id),
  ]);
  logActivity(me, "staff", "Removed a salary entry");
  revalidatePath("/app", "layout");
}

export async function addDocType(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("staff", "full");
  if (!(await canEditPrivate(me))) return { error: DENIED };
  const name = str(f, "name", 60);
  if (name.length < 2) return { error: "Write the document's name." };
  const sql = requireSql();
  const [c] = await sql`SELECT count(*)::int AS n FROM staff_doc_types WHERE business_id = ${biz.id} AND active`;
  if (Number(c.n) >= 30) return { error: "You can have up to 30 documents on the list." };
  await sql`INSERT INTO staff_doc_types (business_id, name, required) VALUES (${biz.id}, ${name}, ${f.get("required") === "on"})
    ON CONFLICT (business_id, lower(name)) DO UPDATE SET active = true, name = excluded.name, required = excluded.required`;
  revalidatePath("/app/staff", "layout");
  logActivity(me, "staff", `Added required document: ${name}`);
  return { ok: true, message: `${name} is on the list.` };
}

/** Takes a document off the list. Files already uploaded for it stay on the staff profiles. */
export async function removeDocType(f: FormData) {
  const { me, biz } = await requireModule("staff", "full");
  if (!(await canEditPrivate(me))) return;
  const [d] = await requireSql()`UPDATE staff_doc_types SET active = false WHERE id = ${Number(f.get("id")) || 0} AND business_id = ${biz.id} RETURNING name`;
  if (d) logActivity(me, "staff", `Removed required document: ${d.name}`);
  revalidatePath("/app/staff", "layout");
}
