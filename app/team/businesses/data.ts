import { requireSql } from "@/lib/db";
import type { Perms, TeamMe } from "@/lib/team";

export const STATUSES = [
  ["trial", "Trial", "b"], ["active", "Active", "g"], ["paused", "Paused", "o"], ["cancelled", "Cancelled", "r"],
] as const;
export const statusLabel = (s: string) => STATUSES.find((x) => x[0] === s)?.[1] ?? s;
export const statusTone = (s: string) => STATUSES.find((x) => x[0] === s)?.[2] ?? "n";

/** Team members with "own only" access to businesses see just the ones they manage or sold. */
export const ownOnly = (perms: Perms) => perms.businesses === "own";

export async function canTouchBusiness(me: TeamMe, perms: Perms, id: number) {
  if (!ownOnly(perms)) return true;
  const [r] = await requireSql()`SELECT 1 FROM businesses WHERE id = ${id} AND (account_manager_id = ${me.id ?? -1} OR sold_by = ${me.id ?? -1})`;
  return !!r;
}
