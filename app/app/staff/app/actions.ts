"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireModule } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { randomToken, sha256 } from "@/lib/password";
import { canEditPrivate } from "@/lib/staff";
import { portalSettings } from "@/lib/portal";
import { KINDS } from "@/lib/portal-text";
import type { ActionState } from "../../actions";

const DENIED = "Only the owner, or people they allow, can do this.";
// An invite or PIN reset opens a person's salary slips and documents, so it needs the same permission as seeing those.
async function allowed() {
  const { me, biz } = await requireModule("staff", "full");
  return { me, biz, ok: await canEditPrivate(me) };
}

/** A one-time link for the staff app, valid for 24 hours. Links made before for the same person stop working. Also used to reset a PIN. */
export async function createInvite(staffId: number): Promise<{ path?: string; error?: string }> {
  const { me, biz, ok } = await allowed();
  if (!ok) return { error: DENIED };
  const sql = requireSql(), token = randomToken(24);
  const [s] = await sql`SELECT name, phone FROM staff WHERE id = ${Number(staffId) || 0} AND business_id = ${biz.id} AND active`;
  if (!s) return { error: "Staff member not found." };
  if (!s.phone) return { error: "Add their mobile number first." };
  await sql.transaction([
    sql`UPDATE staff SET app_off = false WHERE id = ${staffId}`,
    sql`DELETE FROM staff_invites WHERE staff_id = ${staffId} AND used_at IS NULL`,
    sql`INSERT INTO staff_invites (token_hash, business_id, staff_id, created_by, expires_at) VALUES (${sha256(token)}, ${biz.id}, ${staffId}, ${me.id}, now() + interval '24 hours')`,
  ]);
  revalidatePath("/app/staff", "layout");
  logActivity(me, "staff", `Made a staff app link for ${s.name}`);
  return { path: `/staff/invite/${token}` };
}

/** Switches the staff app off or on for one person. Off works at once, on every phone. */
export async function setApp(staffId: number, on: boolean): Promise<{ error?: string }> {
  const { me, biz, ok } = await allowed();
  if (!ok) return { error: DENIED };
  const [s] = await requireSql()`UPDATE staff SET app_off = ${!on} WHERE id = ${Number(staffId) || 0} AND business_id = ${biz.id} RETURNING name`;
  if (s) logActivity(me, "staff", `Switched the staff app ${on ? "on" : "off"} for ${s.name}`);
  revalidatePath("/app/staff", "layout");
  return {};
}

export async function saveSettings(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("staff", "full");
  if (me.role !== "owner") return { error: "Only the owner can change these settings." };
  const num = (k: string, max: number) => Math.min(max, Math.max(0, Math.round(Number(f.get(k)) || 0)));
  const s = portalSettings({
    kinds: Object.fromEntries(KINDS.map((k) => [k, { on: f.get(`on_${k}`) === "on", manager: f.get(`mg_${k}`) === "on" }])),
    paidLeaves: num("paidLeaves", 31), carry: f.get("carry") === "on", warnPct: num("warnPct", 100), slips: f.get("slips") === "on",
  });
  await requireSql()`INSERT INTO staff_portal_settings (business_id, settings) VALUES (${biz.id}, ${JSON.stringify(s)}::jsonb) ON CONFLICT (business_id) DO UPDATE SET settings = excluded.settings, updated_at = now()`;
  revalidatePath("/app", "layout");
  logActivity(me, "staff", "Changed the staff portal settings");
  return { ok: true, message: "Saved. The staff app uses this now." };
}
