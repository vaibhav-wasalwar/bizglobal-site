import Link from "next/link";
import { requireSql } from "@/lib/db";
import { unseal } from "@/lib/secret-box";
import { phoneText, when } from "@/lib/portal-text";

/** What came in through the staff app: contact and bank details. Only for people allowed to see salaries and documents. */
export default async function PortalCard({ id, biz }: { id: number; biz: number }) {
  let s: Record<string, unknown> | undefined;
  try {
    [s] = await requireSql()`SELECT s.address, s.emergency_name, s.emergency_phone, s.bank_enc, s.bank_ifsc, s.app_off, l.last_seen_at, (SELECT count(*)::int FROM staff_documents d WHERE d.staff_id = s.id AND d.status = 'current' AND d.check_status = 'check') AS docs
      FROM staff s LEFT JOIN staff_logins l ON l.id = s.login_id AND l.phone = s.phone WHERE s.id = ${id} AND s.business_id = ${biz}`;
  } catch (e) { console.error("[staff portal card]", (e as Error).message); }
  if (!s) return null;
  const acc = s.bank_enc ? unseal(String(s.bank_enc)) || "Can't be read. Ask for it again." : "";
  const rows = [["Address", s.address], ["Emergency contact", [s.emergency_name, phoneText(String(s.emergency_phone || ""))].filter(Boolean).join(", ")], ["Bank account", acc], ["IFSC", s.bank_ifsc]].filter(([, v]) => v);
  return (
    <div className="app-card" style={{ marginBottom: 18 }}>
      <div className="sp-title"><h2>Contact &amp; bank details</h2><Link className="app-btn sm" href="/app/staff/app">Staff app</Link></div>
      {Number(s.docs) > 0 && <p style={{ marginTop: 0 }}><Link className="u" href="/app/staff/app">{Number(s.docs) === 1 ? "1 document" : `${s.docs} documents`} to check</Link></p>}
      {rows.length === 0 ? <p className="muted" style={{ margin: 0 }}>Nothing added yet. Staff send these from the staff app, and you approve them under Requests.</p>
        : <dl className="sp-facts" style={{ border: 0, padding: 0 }}>{rows.map(([k, v]) => <div key={String(k)}><dt>{String(k)}</dt><dd style={{ overflowWrap: "anywhere" }}>{String(v)}</dd></div>)}</dl>}
      <p className="muted sp-note">Staff app: {s.app_off ? "switched off" : s.last_seen_at ? `last login ${when(s.last_seen_at as Date)}` : "not used yet"}.</p>
    </div>
  );
}
