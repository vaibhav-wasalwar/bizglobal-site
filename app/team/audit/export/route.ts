import { csv } from "@/lib/csv";
import { audit, requireTeam, canView } from "@/lib/team";
import { auditRows, readFilter } from "../query";

// CSV of the audit log for the current filter. Needs the "Export data" permission.
export async function GET(req: Request) {
  const { me, perms } = await requireTeam();
  if (!canView(perms, "audit") || perms.export !== "yes") return new Response("Not allowed", { status: 403 });
  const f = readFilter(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await auditRows(f, 10000);
  await audit(me, "other", "Exported data", "Audit log", `${rows.length} rows, CSV`);
  return csv(`audit-log-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["When (UTC)", "Who", "Role", "Category", "Action", "On", "Details", "IP"],
    ...rows.map((r) => [r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at, r.actor_name, r.actor_role, r.category, r.action, r.target, r.details, r.ip]),
  ]);
}
