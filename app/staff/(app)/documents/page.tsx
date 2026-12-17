import { requireSql } from "@/lib/db";
import { docTypes } from "@/lib/staff";
import { requireStaff } from "@/lib/staff-session";
import { Empty, Head } from "../../bits";
import Docs, { type Doc } from "./Docs";
import { shortDay, STAFF_DOC_MB } from "@/lib/portal-text";

export const metadata = { title: "My documents" };

export default async function Documents() {
  const me = await requireStaff();
  const [types, rows] = await Promise.all([docTypes(me.business_id), requireSql()`
    SELECT d.id, d.doc_type_id, d.check_status, d.check_note, (d.created_at AT TIME ZONE 'Asia/Kolkata')::date::text AS day FROM staff_documents d WHERE d.staff_id = ${me.id} AND d.status = 'current'`]);
  const docs: Doc[] = types.map((t) => {
    const d = rows.find((r) => Number(r.doc_type_id) === t.id);
    return { type: t.id, name: t.name, required: t.required, id: d ? String(d.id) : "", check: String(d?.check_status || ""), note: String(d?.check_note || ""), added: d ? shortDay(String(d.day)) : "" };
  });
  const need = docs.filter((d) => d.required), have = need.filter((d) => d.id && d.check !== "again").length;
  return (
    <>
      <Head title="My documents" />
      {docs.length === 0 ? <Empty icon="file" title="No documents needed" text="Your owner has not asked for any documents." /> : (
        <div className="sa-grid">
          <section className="sa-card"><Docs docs={docs} /></section>
          <div className="sa-col" style={{ order: -1 }}>
            {need.length > 0 && <section className="sa-card"><b>{have} of {need.length} uploaded</b><div className="sa-bar" aria-hidden="true"><i style={{ width: `${(have / need.length) * 100}%` }} /></div></section>}
            <p className="sa-note">Take a photo with your phone or choose a file, up to {STAFF_DOC_MB} MB. Only you and the people your owner allows can see these. Your phone checks that each one is clear before it is sent.</p>
          </div>
        </div>
      )}
    </>
  );
}
