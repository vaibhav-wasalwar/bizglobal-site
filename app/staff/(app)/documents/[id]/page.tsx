import { notFound } from "next/navigation";
import { requireSql } from "@/lib/db";
import { longDay } from "@/lib/staff";
import { requireStaff } from "@/lib/staff-session";
import { Badge, Head, KV } from "../../../bits";

export const metadata = { title: "Document" };

export default async function Document({ params }: { params: Promise<{ id: string }> }) {
  const [me, { id }] = await Promise.all([requireStaff(), params]);
  const [d] = /^[0-9a-f-]{36}$/.test(id) ? await requireSql()`
    SELECT d.mime, d.check_status, d.check_note, d.checked_by_name, (d.created_at AT TIME ZONE 'Asia/Kolkata')::date::text AS day, t.name FROM staff_documents d JOIN staff_doc_types t ON t.id = d.doc_type_id
    WHERE d.id = ${id}::uuid AND d.staff_id = ${me.id} AND d.status = 'current'` : [];
  if (!d) notFound();
  const src = `/api/staff/docs/${id}`, rows: [string, string][] = [["Added", longDay(String(d.day))]];
  if (d.check_status === "ok") rows.push(["Checked by", String(d.checked_by_name)]);
  return (
    <>
      <Head title={String(d.name)} back="/staff/documents">{d.check_status === "check" ? <Badge>Being checked</Badge> : d.check_status === "again" ? <Badge tone="r">Send a new one</Badge> : <Badge tone="g">{d.check_status === "ok" ? "Checked" : "On file"}</Badge>}</Head>
      <div className="sa-col sa-narrow">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {d.mime === "application/pdf" ? <a className="sa-btn" href={src} target="_blank" rel="noopener">Open the PDF</a> : <div className="sa-doc"><img src={src} alt={String(d.name)} /></div>}
        <section className="sa-card"><KV rows={rows} /></section>
        {d.check_note && d.check_status === "again" && <p className="sa-note bad">“{String(d.check_note)}”</p>}
        <p className="sa-note">To change or remove this document, ask your owner.</p>
      </div>
    </>
  );
}
