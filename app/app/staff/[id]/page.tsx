import Link from "next/link";
import { notFound } from "next/navigation";
import ActionForm from "@/components/ActionForm";
import Modal from "@/components/Modal";
import { requireSql } from "@/lib/db";
import { daysInMonth, fmtDate, inr, monthIST, requireModule, todayIST } from "@/lib/biz";
import { canSeePrivate, docTypes, longDay, timeWorked, type DocType } from "@/lib/staff";
import { changeSalary, removeSalaryEntry, saveStaff } from "../actions";
import DocList from "../DocList";
import DocRow from "./DocRow";
import PortalCard from "./PortalCard";

export const metadata = { title: "Staff profile" };
type R = Record<string, unknown>;
const STATUS = [["present", "Present", "Present"], ["half", "Half days", "Half day"], ["leave", "Leave", "Leave"], ["absent", "Absent", "Absent"]];
const monthName = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });
const addMonth = (m: string, by: number) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + by, 1)).toISOString().slice(0, 7); };
const size = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Salary and documents: only called for people allowed to see them. */
async function loadPrivate(id: number, biz: number) {
  const sql = requireSql();
  const [[pay], history, payments, types, docs, log] = await Promise.all([
    sql`SELECT monthly_salary FROM staff WHERE id = ${id} AND business_id = ${biz}` as Promise<R[]>,
    sql`SELECT id, monthly_salary, effective_from::text AS day, reason, changed_by_name FROM staff_salary_history
        WHERE staff_id = ${id} AND business_id = ${biz} ORDER BY effective_from DESC` as Promise<R[]>,
    sql`SELECT month, amount, mode, paid_on::text AS paid_on FROM salary_payments WHERE staff_id = ${id} AND business_id = ${biz} ORDER BY month DESC LIMIT 12` as Promise<R[]>,
    docTypes(biz) as Promise<DocType[]>,
    sql`SELECT d.id, d.doc_type_id, d.mime, d.size_bytes, d.uploaded_by_name, (d.created_at AT TIME ZONE 'Asia/Kolkata')::date::text AS day, t.name
        FROM staff_documents d JOIN staff_doc_types t ON t.id = d.doc_type_id
        WHERE d.staff_id = ${id} AND d.business_id = ${biz} AND d.status = 'current' ORDER BY t.id` as Promise<R[]>,
    sql`SELECT doc_name, action, user_name, created_at FROM staff_document_log WHERE staff_id = ${id} AND business_id = ${biz} ORDER BY created_at DESC LIMIT 8` as Promise<R[]>,
  ]);
  return { salary: Number(pay?.monthly_salary || 0), history, payments, types, docs, log };
}

export default async function StaffProfile({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ month?: string; edit?: string; salary?: string; docs?: string }>;
}) {
  const [{ id: rawId }, sp, { me, biz }] = await Promise.all([params, searchParams, requireModule("staff")]);
  if (!/^\d{1,15}$/.test(rawId)) notFound();
  const id = Number(rawId);
  const sql = requireSql();
  const today = todayIST(), thisMonth = monthIST();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month || "") ? sp.month! : thisMonth;
  const year = month.slice(0, 4);
  const [[s], days, [yr], priv] = await Promise.all([
    sql`SELECT name, phone, role, active, joined_on::text AS joined, left_on::text AS left_on FROM staff WHERE id = ${id} AND business_id = ${biz.id}` as Promise<R[]>,
    sql`SELECT extract(day FROM date)::int AS d, status, check_in FROM attendance
        WHERE staff_id = ${id} AND business_id = ${biz.id} AND to_char(date, 'YYYY-MM') = ${month}` as Promise<R[]>,
    sql`SELECT count(*) FILTER (WHERE status = 'present')::int AS present, count(*) FILTER (WHERE status = 'half')::int AS half,
               count(*) FILTER (WHERE status = 'leave')::int AS leave, count(*) FILTER (WHERE status = 'absent')::int AS absent
        FROM attendance WHERE staff_id = ${id} AND business_id = ${biz.id} AND to_char(date, 'YYYY') = ${year}` as Promise<R[]>,
    canSeePrivate(me).then((ok) => (ok ? loadPrivate(id, biz.id) : null)),
  ]);
  if (!s) notFound();

  const here = `/app/staff/${id}`, name = String(s.name), phone = String(s.phone || "");
  const joined = s.joined ? String(s.joined) : "", left = s.left_on ? String(s.left_on) : "";
  const mark = new Map(days.map((d) => [Number(d.d), d]));
  const blanks = (new Date(month + "-01T00:00:00Z").getUTCDay() + 6) % 7; // weeks start on Monday

  return (
    <div>{/* one root element, so opening the page starts at the top */}
      <p style={{ margin: "0 0 12px" }}><Link className="u" href="/app/staff">← Staff &amp; attendance</Link></p>
      <div className="app-card sp-head">
        <div className="sp-av" aria-hidden="true">{name.split(/\s+/).slice(0, 2).map((w) => [...w][0]).join("").toUpperCase()}</div>
        <div className="sp-who">
          <h1>{name} <span className={`badge ${s.active ? "g" : "n"}`}>{s.active ? "Active" : "Left"}</span></h1>
          <p className="muted">{String(s.role || "No role added")}</p>
        </div>
        <div className="sp-acts">
          {phone && <><a className="app-btn sm" href={`tel:+${phone}`}>Call</a><a className="app-btn sm" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer">WhatsApp</a></>}
          <Link className="app-btn sm pri" href={`${here}?edit=1`}>Edit details</Link>
        </div>
        <dl className="sp-facts">
          <div><dt>Phone</dt><dd>{phone ? `+${phone}` : "Not added"}</dd></div>
          <div><dt>Joining date</dt><dd>{joined ? longDay(joined) : <Link className="u" href={`${here}?edit=1`}>Add joining date</Link>}</dd></div>
          <div><dt>Time worked</dt><dd>{joined ? timeWorked(joined, left || today) : "—"}</dd></div>
          {left && <div><dt>Left on</dt><dd>{longDay(left)}</dd></div>}
          {priv && <div><dt>Current salary</dt><dd>{priv.salary ? `${inr(priv.salary)} a month` : "Not added"}</dd></div>}
        </dl>
      </div>

      <div className="sp-grid">
        <div className="app-card">
          <div className="sp-title"><h2>Attendance</h2>
            <div className="sp-month">
              <Link className="app-btn sm" href={`${here}?month=${addMonth(month, -1)}`} aria-label="Previous month" scroll={false}>‹</Link>
              <b>{monthName(month)}</b>
              {month < thisMonth && <Link className="app-btn sm" href={`${here}?month=${addMonth(month, 1)}`} aria-label="Next month" scroll={false}>›</Link>}
            </div>
          </div>
          <div className="sp-counts">{STATUS.map(([k, l]) => <div key={k}><b>{days.filter((d) => d.status === k).length}</b><span><i className={k} />{l}</span></div>)}</div>
          <div className="sp-cal">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <small key={i}>{d}</small>)}
            {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: daysInMonth(month) }, (_, i) => {
              const d = mark.get(i + 1);
              const tip = d ? `${STATUS.find((x) => x[0] === d.status)?.[2]}${d.check_in ? `, in ${d.check_in}` : ""}` : "Not marked";
              return <span key={i} className={`day ${d ? String(d.status) : ""}`} title={tip}>{i + 1}</span>;
            })}
          </div>
          <p className="muted sp-note">In {year}: {Number(yr?.present)} present, {Number(yr?.half)} half days, {Number(yr?.leave)} leave, {Number(yr?.absent)} absent.</p>
        </div>
        {priv ? <SalaryCard id={id} here={here} history={priv.history} payments={priv.payments} /> : (
          <div className="app-card"><h2>Salary and documents</h2>
            <p className="muted" style={{ margin: 0 }}>Only the owner, or people they allow, can see these. The owner can allow you under Team &amp; invites.</p></div>
        )}
      </div>
      {priv && <PortalCard id={id} biz={biz.id} />}
      {priv && <DocumentsCard id={id} here={here} types={priv.types} docs={priv.docs} log={priv.log} />}

      {sp.edit && (
        <Modal title={`Edit ${name}`} close={here}>
          <ActionForm action={saveStaff} submit="Save" resetOnSuccess={false}>
            <input type="hidden" name="id" value={id} />
            <label>Name<input name="name" required maxLength={80} defaultValue={name} /></label>
            <label>Mobile<input name="phone" inputMode="tel" defaultValue={phone} /></label>
            <label>Role<input name="role" maxLength={80} defaultValue={String(s.role || "")} /></label>
            <label>Joining date<input name="joined_on" type="date" defaultValue={joined} /></label>
            <label>Status<select name="active" defaultValue={s.active ? "yes" : "no"}><option value="yes">Active</option><option value="no">Left</option></select></label>
            <label>Left on (only if they have left)<input name="left_on" type="date" defaultValue={left} /></label>
          </ActionForm>
        </Modal>
      )}
      {priv && sp.salary && (
        <Modal title="Change salary" close={here}>
          <ActionForm action={changeSalary} submit="Save new salary">
            <input type="hidden" name="staff_id" value={id} />
            <label>New monthly salary ₹<input name="monthly_salary" type="number" min={1} required /></label>
            <label>Starts from<input name="effective_from" type="date" max={today} defaultValue={today} required /></label>
            <label>Reason (optional)<input name="reason" maxLength={120} placeholder="Yearly hike, promotion…" /></label>
          </ActionForm>
          <p className="muted" style={{ fontSize: 13.5, marginBottom: 0 }}>The Salary page uses the old salary for days before this date and the new one from this date. Months already paid don&apos;t change.</p>
        </Modal>
      )}
      {priv && sp.docs && <Modal title="Required documents" close={here}><DocList types={priv.types} /></Modal>}
    </div>
  );
}

function SalaryCard({ id, here, history, payments }: { id: number; here: string; history: R[]; payments: R[] }) {
  return (
    <div className="app-card">
      <div className="sp-title"><h2>Salary</h2><Link className="app-btn sm" href={`${here}?salary=1`}>Change salary</Link></div>
      {history.length === 0 ? <p className="muted">No salary added yet.</p> : (
        <ul className="sp-line">{history.map((h, i) => {
          const older = history[i + 1];
          const diff = older ? Number(h.monthly_salary) - Number(older.monthly_salary) : 0;
          return (
            <li key={String(h.id)} className={i ? "" : "now"}>
              <div><b>{inr(Number(h.monthly_salary))}</b>{diff !== 0 && <span className={`badge ${diff > 0 ? "g" : "r"}`}>{diff > 0 ? "+" : "−"}{inr(Math.abs(diff))}</span>}
                <span className="muted">From {longDay(String(h.day))}{h.reason ? ` · ${h.reason}` : ""}{h.changed_by_name ? ` · by ${h.changed_by_name}` : ""}</span></div>
              {history.length > 1 && (
                <form action={removeSalaryEntry}><input type="hidden" name="staff_id" value={id} /><input type="hidden" name="id" value={String(h.id)} />
                  <button className="linkbtn" title="Remove this entry if it was a mistake">remove</button></form>
              )}
            </li>
          );
        })}</ul>
      )}
      {payments.length > 0 && <>
        <h3 className="sp-h3">Salary paid</h3>
        <table><tbody>{payments.map((p) => (
          <tr key={String(p.month)}><td>{monthName(String(p.month))}</td><td><b>{inr(Number(p.amount))}</b></td><td className="muted">{String(p.mode)}, {longDay(String(p.paid_on))}</td></tr>
        ))}</tbody></table>
      </>}
    </div>
  );
}

function DocumentsCard({ id, here, types, docs, log }: { id: number; here: string; types: DocType[]; docs: R[]; log: R[] }) {
  const docFor = (t: number) => {
    const d = docs.find((x) => Number(x.doc_type_id) === t);
    return d ? { id: String(d.id), mime: String(d.mime), size: size(Number(d.size_bytes)), on: longDay(String(d.day)), by: String(d.uploaded_by_name || "") } : null;
  };
  const required = types.filter((t) => t.required), have = required.filter((t) => docFor(t.id)).length;
  const retired = docs.filter((d) => !types.some((t) => t.id === Number(d.doc_type_id)));
  return (
    <div className="app-card">
      <div className="sp-title"><h2>Documents</h2><Link className="app-btn sm" href={`${here}?docs=1`}>Edit required list</Link></div>
      {required.length > 0 && <>
        <p className="muted" style={{ margin: "0 0 8px" }}>{have} of {required.length} required documents uploaded</p>
        <div className="sp-bar" aria-hidden="true"><i style={{ width: `${(have / required.length) * 100}%` }} /></div>
      </>}
      {types.length + retired.length === 0 ? <p className="muted">Your document list is empty. Add what you collect from staff with “Edit required list”.</p> : (
        <ul className="sp-docs">
          {types.map((t) => <DocRow key={t.id} staffId={id} typeId={t.id} name={t.name} required={t.required} doc={docFor(t.id)} />)}
          {retired.map((d) => <DocRow key={String(d.doc_type_id)} staffId={id} typeId={Number(d.doc_type_id)} name={String(d.name)} required={false} retired doc={docFor(Number(d.doc_type_id))} />)}
        </ul>
      )}
      <p className="muted sp-note">Photos or PDF, up to 4 MB. Files are private: only the owner and people they allow can open them.</p>
      {log.length > 0 && (
        <details className="sp-log"><summary>Who opened or changed documents</summary>
          <ul>{log.map((l, i) => <li key={i}><b>{String(l.user_name || "Someone")}</b> {String(l.action)} {String(l.doc_name)} <span className="muted">· {fmtDate(l.created_at)}</span></li>)}</ul>
        </details>
      )}
    </div>
  );
}
