import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import Modal from "@/components/Modal";
import { requireSql } from "@/lib/db";
import { bizId, requireModule, todayIST } from "@/lib/biz";
import { canSeePrivate, docTypes } from "@/lib/staff";
import { markAttendance, saveStaff } from "./actions";
import DocList from "./DocList";
import StaffSearch from "./StaffSearch";

export const metadata = { title: "Staff & attendance" };
type R = Record<string, string | number | boolean | null>;
const BTN = [["present", "P", "Present"], ["half", "½", "Half day"], ["absent", "A", "Absent"], ["leave", "L", "Leave"]];

export default async function Staff({ searchParams }: { searchParams: Promise<{ date?: string; docs?: string }> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date || "") ? sp.date! : todayIST();
  const month = date.slice(0, 7);
  const sql = requireSql();
  const [{ me }, rows] = await Promise.all([requireModule("staff"), sql`
    SELECT s.id, s.name, s.phone, s.role, s.active, a.status, a.check_in,
      (SELECT coalesce(sum(CASE WHEN x.status IN ('present','leave') THEN 1 WHEN x.status = 'half' THEN 0.5 ELSE 0 END), 0)
         FROM attendance x WHERE x.staff_id = s.id AND to_char(x.date, 'YYYY-MM') = ${month}) AS days_month,
      (SELECT count(*) FROM staff_documents d JOIN staff_doc_types t ON t.id = d.doc_type_id AND t.active AND t.required
         WHERE d.staff_id = s.id AND d.status = 'current') AS docs
    FROM staff s LEFT JOIN attendance a ON a.staff_id = s.id AND a.date = ${date}::date
    WHERE s.business_id = ${id} ORDER BY s.active DESC, s.name` as Promise<R[]>]);
  const priv = await canSeePrivate(me);
  const types = priv ? await docTypes(id) : [];
  const need = types.filter((t) => t.required).length;
  const here = `/app/staff?date=${date}`;
  return (
    <>
      <div className="app-top">
        <div><h1>Staff &amp; attendance</h1><p className="muted" style={{ margin: 0 }}>Mark attendance each day. Salary is worked out from it.</p></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link className="app-btn sm" href="/app/staff/app">Staff app</Link>
          {priv && <Link className="app-btn sm" href={`${here}&docs=1`}>Required documents</Link>}
          <form style={{ display: "flex", gap: 8 }}><input type="date" name="date" defaultValue={date} style={{ width: "auto" }} /><button className="app-btn sm">Go</button></form>
        </div>
      </div>
      {rows.length > 0 && <StaffSearch staff={rows.map((s) => ({ id: Number(s.id), name: String(s.name), role: String(s.role || ""), phone: String(s.phone || ""), active: !!s.active }))} />}
      <div className="app-two">
        <div className="app-card">
          <h2>Add staff</h2>
          <ActionForm action={saveStaff} submit="Add staff">
            <label>Name<input name="name" required maxLength={80} /></label>
            <label>Mobile<input name="phone" inputMode="tel" /></label>
            <label>Role<input name="role" placeholder="Stylist, cashier…" maxLength={80} /></label>
            <label>Joining date<input name="joined_on" type="date" /></label>
            {priv && <label>Monthly salary ₹<input name="monthly_salary" type="number" min={0} /></label>}
          </ActionForm>
        </div>
        <div className="app-card" style={{ overflowX: "auto" }}>
          <h2>Attendance · {new Date(date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</h2>
          {rows.length === 0 ? <p className="muted">Add your staff to start marking attendance.</p> : (
            <table>
              <thead><tr><th>Name</th><th>Attendance</th><th>Days this month</th>{priv && need > 0 && <th>Documents</th>}</tr></thead>
              <tbody>{rows.map((s) => (
                <tr key={String(s.id)} style={s.active ? undefined : { opacity: 0.5 }}>
                  <td><Link className="u" href={`/app/staff/${s.id}`}><b>{String(s.name)}</b></Link>{(s.role || s.phone) && <><br /><span className="muted" style={{ fontSize: 13 }}>{[s.role, s.phone && `+${s.phone}`].filter(Boolean).join(" · ")}</span></>}</td>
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
                  {priv && need > 0 && <td><span className={`badge ${Number(s.docs) >= need ? "g" : ""}`}>{Number(s.docs)}/{need}</span></td>}
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>
      {priv && sp.docs && <Modal title="Required documents" close={here}><DocList types={types} /></Modal>}
    </>
  );
}
