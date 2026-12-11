"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { audit, canEdit, requireTeam } from "@/lib/team";
import { BIZ_MODULES, moduleLabel } from "@/lib/modules";
import type { ActionState } from "@/app/app/actions";
import { canTouchBusiness, STATUSES, statusLabel } from "./data";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const idOrNull = (v: string) => (Number(v) > 0 ? Number(v) : null);

/** Account details the team keeps for a business: status, plan, trial end, owner on the team, notes. */
export async function saveAccount(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, perms } = await requireTeam();
  const id = Number(f.get("id")) || 0;
  if (!canEdit(perms, "businesses")) return { error: "Your role can only view businesses." };
  if (!(await canTouchBusiness(me, perms, id))) return { error: "This business isn't assigned to you." };
  const status = str(f, "status");
  if (!STATUSES.some((s) => s[0] === status)) return { error: "Please choose a status." };
  const trial = str(f, "trial_ends_on", 10);
  if (trial && !/^\d{4}-\d{2}-\d{2}$/.test(trial)) return { error: "Trial end date doesn't look right." };
  const plan = idOrNull(str(f, "plan_id")), am = idOrNull(str(f, "account_manager_id")), sold = idOrNull(str(f, "sold_by"));
  const notes = str(f, "team_notes", 2000);

  const sql = requireSql();
  const [old] = await sql`
    SELECT b.name, b.status, b.trial_ends_on::text AS trial, b.team_notes,
           p.name AS plan, am.name AS am, sb.name AS sold
    FROM businesses b LEFT JOIN plans p ON p.id = b.plan_id
    LEFT JOIN users am ON am.id = b.account_manager_id LEFT JOIN users sb ON sb.id = b.sold_by
    WHERE b.id = ${id}`;
  if (!old) return { error: "Business not found." };
  const [now] = await sql`
    UPDATE businesses b SET status = ${status}, plan_id = ${plan}, trial_ends_on = ${trial || null},
           account_manager_id = (SELECT id FROM users WHERE id = ${am} AND kind = 'team'),
           sold_by = (SELECT id FROM users WHERE id = ${sold} AND kind = 'team'), team_notes = ${notes}
    WHERE b.id = ${id}
    RETURNING (SELECT name FROM plans WHERE id = b.plan_id) AS plan,
              (SELECT name FROM users WHERE id = b.account_manager_id) AS am,
              (SELECT name FROM users WHERE id = b.sold_by) AS sold`;
  const changes: string[] = [];
  if (old.status !== status) changes.push(`status ${statusLabel(String(old.status))} → ${statusLabel(status)}`);
  if ((old.plan ?? "") !== (now.plan ?? "")) changes.push(`plan ${old.plan ?? "none"} → ${now.plan ?? "none"}`);
  if ((old.trial ?? "") !== trial) changes.push(`trial ends ${trial || "not set"}`);
  if ((old.am ?? "") !== (now.am ?? "")) changes.push(`account manager ${now.am ?? "none"}`);
  if ((old.sold ?? "") !== (now.sold ?? "")) changes.push(`sold by ${now.sold ?? "none"}`);
  if (old.team_notes !== notes) changes.push("notes edited");
  if (changes.length) await audit(me, "other", "Updated business", String(old.name), changes.join(" · "), { business_id: id });
  revalidatePath(`/team/businesses/${id}`);
  return { ok: true, message: changes.length ? "Saved." : "Nothing changed." };
}

/** Switch modules on or off for one business. Only changed switches are written and logged. */
export async function saveModules(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, perms } = await requireTeam();
  const id = Number(f.get("id")) || 0;
  if (!canEdit(perms, "modules")) return { error: "Your role can't change modules." };
  if (!(await canTouchBusiness(me, perms, id))) return { error: "This business isn't assigned to you." };
  const sql = requireSql();
  const [b] = await sql`SELECT name, (SELECT coalesce(array_agg(module), '{}') FROM business_modules WHERE business_id = ${id} AND NOT enabled) AS off
                        FROM businesses WHERE id = ${id}`;
  if (!b) return { error: "Business not found." };
  const wasOff = new Set(b.off as string[]);
  const on: string[] = [], off: string[] = [];
  for (const m of BIZ_MODULES) {
    const want = f.get(`m.${m.key}`) === "on";
    if (want && wasOff.has(m.key)) on.push(m.key);
    if (!want && !wasOff.has(m.key)) off.push(m.key);
  }
  if (!on.length && !off.length) return { ok: true, message: "Nothing changed." };
  if (BIZ_MODULES.length - wasOff.size - off.length + on.length === 0) return { error: "Leave at least one module on. To stop the business, set its status to Paused." };
  const changed = [...on.map((k) => ({ k, en: true })), ...off.map((k) => ({ k, en: false }))];
  await sql.transaction(changed.map(({ k, en }) => sql`
    INSERT INTO business_modules (business_id, module, enabled, updated_by) VALUES (${id}, ${k}, ${en}, ${me.id})
    ON CONFLICT (business_id, module) DO UPDATE SET enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = now()`));
  for (const { k, en } of changed) await audit(me, "modules", en ? "Module on" : "Module off", String(b.name), moduleLabel(k), { module: k, business_id: id });
  revalidatePath(`/team/businesses/${id}`);
  return { ok: true, message: `Saved ${changed.length} change${changed.length === 1 ? "" : "s"}. The business sees it on their next page load.` };
}
