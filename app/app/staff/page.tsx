import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { bizId, requireBusiness, todayIST } from "@/lib/biz";
import { markAttendance, saveStaff } from "./actions";

export const metadata = { title: "Staff & attendance" };
type R = Record<string, string | number | boolean | null>;
const BTN = [["present", "P", "Present"], ["half", "½", "Half day"], ["absent", "A", "Absent"], ["leave", "L", "Leave"]];

export default async function Staff({ searchParams }: { searchParams: Promise<{ date?: string; edit?: string }> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date || "") ? sp.date! : todayIST();
  const month = date.slice(0, 7);
  const sql = requireSql();
  const [, rows] = await Promise.all([requireBusiness(), sql`
    SELECT s.*, a.status, a.check_in,
      (SELECT coalesce(sum(CASE WHEN x.status IN ('present','leave') THEN 1 WHEN x.status = 'half' THEN 0.5 ELSE 0 END), 0)
         FROM attendance x WHERE x.staff_id = s.id AND to_char(x.date, 'YYYY-MM') = ${month}) AS days_month
    FROM staff s LEFT JOIN attendance a ON a.staff_id = s.id AND a.date = ${date}::date
    WHERE s.business_id = ${id} ORDER BY s.active DESC, s.name` as Promise<R[]>]);
  const ed = sp.edit ? rows.find((r) => String(r.id) === sp.edit) : undefined;
  return (
    <>
      <div className="app-top">
        <div><h1>Staff &amp; attendance</h1><p className="muted" style={{ margin: 0 }}>Mark attendance each day. Salary is worked out from it.</p></div>
        <form style={{ display: "flex", gap: 8 }}><input type="date" name="date" defaultValue={date} style={{ width: "auto" }} /><button className="app-btn sm">Go</button></form>
      </div>
      <div className="app-two">
        <div className="app-card">
          <h2>{ed ? `Edit ${ed.name}` : "Add staff"}</h2>
          <ActionForm action={saveStaff} submit={ed ? "Save" : "Add staff"} key={String(ed?.id ?? "new")}>
            {ed && <input type="hidden" name="id" value={String(ed.id)} />}
            <label>Name<input name="name" required maxLength={80} defaultValue={String(ed?.name ?? "")} /></label>
            <label>Mobile<input name="phone" inputMode="tel" defaultValue={String(ed?.phone ?? "")} /></label>
            <label>Role<input name="role" placeholder="Stylist, cashier…" maxLength={80} defaultValue={String(ed?.role ?? "")} /></label>
            <label>Monthly salary ₹<input name="monthly_salary" type="number" min={0} defaultValue={ed ? Number(ed.monthly_salary) : ""} /></label>
            <label className="check"><input type="checkbox" name="active" defaultChecked={ed ? !!ed.active : true} /> Active</label>
          </ActionForm>
          {ed && <p style={{ marginTop: 10 }}><Link className="u" href={`/app/staff?date=${date}`}>Cancel editing</Link></p>}
        </div>
        <div className="app-card" style={{ overflowX: "auto" }}>
          <h2>Attendance · {new Date(date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</h2>
          {rows.length === 0 ? <p className="muted">Add your staff to start marking attendance.</p> : (
            <table>
              <thead><tr><th>Name</th><th>Role</th><th>Attendance</th><th>Days this month</th><th></th></tr></thead>
              <tbody>{rows.map((s) => (
                <tr key={String(s.id)} style={s.active ? undefined : { opacity: 0.5 }}>
                  <td><b>{String(s.name)}</b>{s.phone ? <><br /><span className="muted" style={{ fontSize: 13 }}>+{String(s.phone)}</span></> : null}</td>
                  <td>{String(s.role || "—")}</td>
                  <td>
                    <div className="att">
                      {BTN.map(([k, l, t]) => (
                        <form key={k} action={markAttendance}>
                          <input type="hidden" name="staff_id" value={String(s.id)} /><input type="hidden" name="date" value={date} /><input type="hidden" name="status" value={k} />
                          <button className={s.status === k ? `on ${k}` : ""} title={t}>{l}</button>
                        </form>
                      ))}
                      {s.check_in && <span className="muted" style={{ fontSize: 12.5 }}>in {String(s.check_in)}</span>}
                    </div>
                  </td>
                  <td>{Number(s.days_month)}</td>
                  <td><Link className="app-btn sm" href={`/app/staff?date=${date}&edit=${s.id}`}>Edit</Link></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
