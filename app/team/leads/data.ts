import { requireSql } from "@/lib/db";
import type { Perms, TeamMe } from "@/lib/team";

/** "Own only" access to leads = leads assigned to you. */
export const leadsOwnOnly = (perms: Perms) => perms.leads === "own";

export async function canTouchLead(me: TeamMe, perms: Perms, id: number) {
  const [r] = await requireSql()`SELECT assigned_to FROM leads WHERE id = ${id}`;
  if (!r) return false;
  return !leadsOwnOnly(perms) || Number(r.assigned_to) === me.id;
}
