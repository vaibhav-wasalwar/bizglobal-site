import { requireSql } from "@/lib/db";
import type { Perms, TeamMe } from "@/lib/team";

/** "Own only" access to tickets = tickets assigned to you, plus unassigned ones you can pick up. */
export const ticketsOwnOnly = (perms: Perms) => perms.tickets === "own";

export async function canTouchTicket(me: TeamMe, perms: Perms, id: number) {
  const [r] = await requireSql()`SELECT assigned_to FROM tickets WHERE id = ${id}`;
  if (!r) return false;
  return !ticketsOwnOnly(perms) || r.assigned_to == null || Number(r.assigned_to) === me.id;
}
