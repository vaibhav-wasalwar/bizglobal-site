import { requireSql } from "./db";

// Where each staff member works. Nothing is stored on the staff row: it follows from their shifts (staff_transfers).
//   usual branch = the newest permanent shift that has started, or Main branch
//   today        = the few-days shift running today, or the usual branch
// A person has at most one open shift (running for a few days, or not started yet), so shifts never overlap.

export type Branch = { id: number; name: string; main: boolean };
export type OpenShift = { id: number; to: number; from: string; till: string | null; running: boolean };
export type BranchStaff = { id: number; name: string; role: string; home: number; now: number; open: OpenShift | null };
export type Shift = {
  id: number; name: string; fromName: string; toName: string; from: string; till: string | null; reason: string;
  by: string; byRole: string; at: string; day: string; state: "active" | "upcoming" | "done" | "ended" | "early" | "cancelled"; closedBy: string;
};
type R = Record<string, string | number | boolean | null>;

export async function branchesOf(biz: number): Promise<Branch[]> {
  const sql = requireSql();
  const read = () => sql`SELECT id, name, is_main FROM branches WHERE business_id = ${biz} ORDER BY is_main DESC, id` as Promise<R[]>;
  let rows = await read();
  if (!rows.some((b) => b.is_main)) { // a business that joined after the table was made
    await sql`INSERT INTO branches (business_id, name, is_main) VALUES (${biz}, 'Main branch', true) ON CONFLICT DO NOTHING`;
    rows = await read();
  }
  return rows.map((b) => ({ id: Number(b.id), name: String(b.name), main: !!b.is_main }));
}

/** Everyone who still works here, with their branch on `today` (YYYY-MM-DD, India time). */
export async function staffByBranch(biz: number, main: number, today: string): Promise<BranchStaff[]> {
  const rows = await requireSql()`
    SELECT s.id, s.name, s.role, coalesce(h.to_branch_id, ${main}::bigint) AS home,
      o.id AS open_id, o.to_branch_id AS open_to, o.starts_on::text AS open_from, o.ends_on::text AS open_till
    FROM staff s
    LEFT JOIN LATERAL (SELECT to_branch_id FROM staff_transfers t WHERE t.staff_id = s.id AND t.ends_on IS NULL AND t.closed_at IS NULL AND t.starts_on <= ${today}::date
      ORDER BY t.starts_on DESC, t.id DESC LIMIT 1) h ON true
    LEFT JOIN LATERAL (SELECT id, to_branch_id, starts_on, ends_on FROM staff_transfers t WHERE t.staff_id = s.id AND t.closed_at IS NULL
      AND (t.ends_on >= ${today}::date OR (t.ends_on IS NULL AND t.starts_on > ${today}::date)) ORDER BY t.id DESC LIMIT 1) o ON true
    WHERE s.business_id = ${biz} AND s.active ORDER BY s.name, s.id` as R[];
  return rows.map((r) => {
    const open = r.open_id ? { id: Number(r.open_id), to: Number(r.open_to), from: String(r.open_from), till: r.open_till ? String(r.open_till) : null, running: String(r.open_from) <= today } : null;
    return { id: Number(r.id), name: String(r.name), role: String(r.role || ""), home: Number(r.home), now: open?.running ? open.to : Number(r.home), open };
  });
}

/** The newest shifts first. */
export async function shiftHistory(biz: number, today: string, limit: number, offset: number): Promise<Shift[]> {
  const rows = await requireSql()`
    SELECT t.id, s.name, a.name AS from_name, b.name AS to_name, t.starts_on::text AS starts, t.ends_on::text AS ends, t.reason, t.created_by_name, t.created_by_role, t.closed_by_name,
      to_char(t.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, to_char(t.created_at AT TIME ZONE 'Asia/Kolkata', 'FMHH12:MI am') AS at,
      CASE WHEN t.closed_at IS NOT NULL THEN CASE WHEN (t.closed_at AT TIME ZONE 'Asia/Kolkata')::date < t.starts_on THEN 'cancelled' ELSE 'early' END
        WHEN t.starts_on > ${today}::date THEN 'upcoming' WHEN t.ends_on IS NULL THEN 'done' WHEN t.ends_on >= ${today}::date THEN 'active' ELSE 'ended' END AS state
    FROM staff_transfers t JOIN staff s ON s.id = t.staff_id JOIN branches a ON a.id = t.from_branch_id JOIN branches b ON b.id = t.to_branch_id
    WHERE t.business_id = ${biz} ORDER BY t.created_at DESC, t.id DESC LIMIT ${limit} OFFSET ${offset}` as R[];
  return rows.map((r) => ({
    id: Number(r.id), name: String(r.name), fromName: String(r.from_name), toName: String(r.to_name), from: String(r.starts), till: r.ends ? String(r.ends) : null,
    reason: String(r.reason), by: String(r.created_by_name), byRole: String(r.created_by_role), at: String(r.at), day: String(r.day), state: r.state as Shift["state"], closedBy: String(r.closed_by_name),
  }));
}
