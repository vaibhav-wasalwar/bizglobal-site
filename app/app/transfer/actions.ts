"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireModule, todayIST } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { branchesOf, staffByBranch } from "@/lib/branches";
import { isDay, longDay } from "@/lib/staff";
import type { ActionState } from "../actions";

const MAX_BRANCHES = 50, MAX_STAFF = 200;
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const yearFrom = (d: string) => new Date(Date.parse(d) + 366 * 864e5).toISOString().slice(0, 10);

export type ShiftInput = { staff: number[]; to: number; from: string; till: string | null; reason: string };

/** Shifts one or more staff to a branch: all of them, or none if one can't be shifted. */
export async function shiftStaff(input: ShiftInput): Promise<ActionState> {
  const { me, biz } = await requireModule("transfer", "full");
  const ids = [...new Set((Array.isArray(input?.staff) ? input.staff : []).map(Number))].filter((n) => Number.isSafeInteger(n) && n > 0);
  const to = Number(input?.to), from = String(input?.from ?? ""), till = input?.till ? String(input.till) : null, today = todayIST();
  const reason = String(input?.reason ?? "").trim().slice(0, 120);
  if (!ids.length) return { error: "Select at least one staff member." };
  if (ids.length > MAX_STAFF) return { error: `Shift up to ${MAX_STAFF} staff at a time.` };
  if (!isDay(from)) return { error: "Pick the date the shift starts." };
  if (from < today) return { error: "The shift can't start before today." };
  if (from > yearFrom(today)) return { error: "The start date is too far away." };
  if (till && !isDay(till)) return { error: "Pick the last day of the shift." };
  if (till && till < from) return { error: "The last day is before the first day." };
  if (till && till > yearFrom(from)) return { error: "For more than a year, choose Permanent." };

  const branches = await branchesOf(biz.id), main = branches.find((b) => b.main)!.id;
  const branch = branches.find((b) => b.id === to);
  if (!branch) return { error: "Choose the branch to shift to." };
  const staff = (await staffByBranch(biz.id, main, today)).filter((s) => ids.includes(s.id));
  if (staff.length !== ids.length) return { error: "Someone you selected no longer works here. Refresh the page and try again." };
  const busy = staff.filter((s) => s.open).map((s) => s.name), there = staff.filter((s) => s.home === to).map((s) => s.name);
  if (busy.length) return { error: `${busy.join(", ")} already ${busy.length > 1 ? "have" : "has"} a shift. End it in Shift history first.` };
  if (there.length) return { error: `${there.join(", ")} already ${there.length > 1 ? "work" : "works"} at ${branch.name}.` };

  const sql = requireSql();
  // The first query makes a second person shifting the same staff wait, so the checks in the second one are still true when it saves.
  const [, saved] = await sql.transaction([
    sql`SELECT id FROM staff WHERE id = ANY(${ids}::bigint[]) AND business_id = ${biz.id} ORDER BY id FOR UPDATE`,
    sql`WITH pick AS (
        SELECT s.id, coalesce((SELECT t.to_branch_id FROM staff_transfers t WHERE t.staff_id = s.id AND t.ends_on IS NULL AND t.closed_at IS NULL AND t.starts_on <= ${today}::date
            ORDER BY t.starts_on DESC, t.id DESC LIMIT 1), ${main}::bigint) AS home,
          EXISTS (SELECT 1 FROM staff_transfers t WHERE t.staff_id = s.id AND t.closed_at IS NULL AND (t.ends_on >= ${today}::date OR (t.ends_on IS NULL AND t.starts_on > ${today}::date))) AS busy
        FROM staff s WHERE s.id = ANY(${ids}::bigint[]) AND s.business_id = ${biz.id} AND s.active)
      INSERT INTO staff_transfers (business_id, staff_id, from_branch_id, to_branch_id, starts_on, ends_on, reason, created_by, created_by_name, created_by_role)
      SELECT ${biz.id}::bigint, id, home, ${to}::bigint, ${from}::date, ${till}::date, ${reason}::text, ${me.id}::bigint, ${me.name || me.email || "Someone"}::text, ${me.role}::text FROM pick
      WHERE (SELECT count(*) = ${ids.length}::int AND bool_and(NOT busy AND home <> ${to}::bigint) FROM pick)
      RETURNING id`,
  ]);
  if (saved.length !== ids.length) return { error: "Someone else just shifted one of these staff. Refresh the page and try again." };
  const names = staff.map((s) => s.name).join(", ");
  const when = till ? (till === from ? `on ${longDay(from)}` : `from ${longDay(from)} to ${longDay(till)}`) : from === today ? "permanently" : `permanently from ${longDay(from)}`;
  logActivity(me, "transfer", `Shifted ${names} to ${branch.name} ${when}`);
  revalidatePath("/app/transfer");
  return { ok: true, message: `${staff.length === 1 ? names : `${staff.length} staff`} shifted to ${branch.name} ${when}.` };
}

/** Brings someone back before the last day, or cancels a shift that has not started. */
export async function endShift(f: FormData) {
  const { me, biz } = await requireModule("transfer", "full");
  const today = todayIST();
  const [t] = await requireSql()`UPDATE staff_transfers SET closed_at = now(), closed_by_name = ${me.name || me.email || "Someone"}
    WHERE id = ${Number(f.get("id")) || 0} AND business_id = ${biz.id} AND closed_at IS NULL
      AND (ends_on >= ${today}::date OR (ends_on IS NULL AND starts_on > ${today}::date))
    RETURNING starts_on > ${today}::date AS cancelled, (SELECT name FROM staff WHERE id = staff_id) AS name, (SELECT name FROM branches WHERE id = to_branch_id) AS branch`;
  if (t) logActivity(me, "transfer", t.cancelled ? `Cancelled the shift of ${t.name} to ${t.branch}` : `Brought ${t.name} back early from ${t.branch}`);
  revalidatePath("/app/transfer");
}

/** Adds a branch, or renames one. Owner only, whatever level a manager has. */
export async function saveBranch(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("transfer", "full");
  if (me.role !== "owner") return { error: "Only the owner can add or rename branches." };
  const name = str(f, "name", 60).replace(/\s+/g, " "), id = Number(f.get("id")) || 0;
  if (name.length < 2) return { error: "Write the branch name." };
  const branches = await branchesOf(biz.id);
  if (branches.some((b) => b.id !== id && b.name.toLowerCase() === name.toLowerCase())) return { error: "You already have a branch with this name." };
  const old = branches.find((b) => b.id === id);
  if (id && !old) return { error: "This branch was not found." };
  if (!id && branches.length >= MAX_BRANCHES) return { error: `You can have up to ${MAX_BRANCHES} branches.` };
  const sql = requireSql();
  try {
    if (id) await sql`UPDATE branches SET name = ${name} WHERE id = ${id} AND business_id = ${biz.id}`;
    else await sql`INSERT INTO branches (business_id, name) VALUES (${biz.id}, ${name})`;
  } catch (e) {
    if (/duplicate key/i.test((e as Error).message)) return { error: "You already have a branch with this name." };
    console.error("[branch]", (e as Error).message);
    return { error: "Something went wrong. Please try again." };
  }
  if (!old) logActivity(me, "transfer", `Added branch: ${name}`);
  else if (old.name !== name) logActivity(me, "transfer", `Renamed branch ${old.name} to ${name}`);
  revalidatePath("/app/transfer");
  redirect("/app/transfer");
}
