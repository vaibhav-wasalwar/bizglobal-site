"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireModule } from "@/lib/biz";
import { randomToken, sha256 } from "@/lib/password";
import { canSeePrivate } from "@/lib/staff";
import { notice, portalSettings } from "@/lib/portal";
import { KINDS } from "@/lib/portal-text";
import type { ActionState } from "../../actions";

const DENIED = "Only the owner, or people they allow, can do this.";
// An invite or PIN reset opens a person's salary slips and documents, so it needs the same permission as seeing those.
async function allowed() {
  const { me, biz } = await requireModule("staff");
  return { me, biz, ok: await canSeePrivate(me) };
}

/** A one-time link for the staff app, valid for 24 hours. Links made before for the same person stop working. Also used to reset a PIN. */
export async function createInvite(staffId: number): Promise<{ path?: string; error?: string }> {
  const { me, biz, ok } = await allowed();
  if (!ok) return { error: DENIED };
  const sql = requireSql(), token = randomToken(24);
  const [s] = await sql`SELECT phone FROM staff WHERE id = ${Number(staffId) || 0} AND business_id = ${biz.id} AND active`;
  if (!s) return { error: "Staff member not found." };
  if (!s.phone) return { error: "Add their mobile number first." };
  await sql.transaction([
    sql`UPDATE staff SET app_off = false WHERE id = ${staffId}`,
    sql`DELETE FROM staff_invites WHERE staff_id = ${staffId} AND used_at IS NULL`,
    sql`INSERT INTO staff_invites (token_hash, business_id, staff_id, created_by, expires_at) VALUES (${sha256(token)}, ${biz.id}, ${staffId}, ${me.id}, now() + interval '24 hours')`,
  ]);
  revalidatePath("/app/staff", "layout");
  return { path: `/staff/invite/${token}` };
}

/** Switches the staff app off or on for one person. Off works at once, on every phone. */
export async function setApp(staffId: number, on: boolean): Promise<{ error?: string }> {
  const { biz, ok } = await allowed();
  if (!ok) return { error: DENIED };
  await requireSql()`UPDATE staff SET app_off = ${!on} WHERE id = ${Number(staffId) || 0} AND business_id = ${biz.id}`;
  revalidatePath("/app/staff", "layout");
  return {};
}

/** Looks good, or ask for a new one, for a document the staff member sent. */
export async function checkDoc(id: string, good: boolean, note: string): Promise<{ error?: string }> {
  const { me, biz, ok } = await allowed();
  if (!ok) return { error: DENIED };
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: "Document not found." };
  const text = String(note || "").trim().slice(0, 200);
  const [d] = await requireSql()`UPDATE staff_documents d SET check_status = ${good ? "ok" : "again"}, check_note = ${good ? "" : text}, checked_by_name = ${me.name || "Owner"} FROM staff_doc_types t
    WHERE d.id = ${id}::uuid AND d.business_id = ${biz.id} AND d.status = 'current' AND d.check_status = 'check' AND t.id = d.doc_type_id RETURNING d.staff_id, t.name`;
  if (!d) return { error: "This document was already checked or replaced." };
  await notice(biz.id, Number(d.staff_id), "file", good ? `${d.name} checked` : `Send a new ${d.name}`, good ? "Your owner says it looks good." : text || "The one you sent can't be used.", "/staff/documents");
  revalidatePath("/app/staff", "layout");
  return {};
}

export async function saveSettings(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireModule("staff");
  if (me.role !== "owner") return { error: "Only the owner can change these settings." };
  const num = (k: string, max: number) => Math.min(max, Math.max(0, Math.round(Number(f.get(k)) || 0)));
  const s = portalSettings({
    kinds: Object.fromEntries(KINDS.map((k) => [k, { on: f.get(`on_${k}`) === "on", manager: f.get(`mg_${k}`) === "on" }])),
    paidLeaves: num("paidLeaves", 31), carry: f.get("carry") === "on", warnPct: num("warnPct", 100), slips: f.get("slips") === "on",
  });
  await requireSql()`INSERT INTO staff_portal_settings (business_id, settings) VALUES (${biz.id}, ${JSON.stringify(s)}::jsonb) ON CONFLICT (business_id) DO UPDATE SET settings = excluded.settings, updated_at = now()`;
  revalidatePath("/app", "layout");
  return { ok: true, message: "Saved. The staff app uses this now." };
}
