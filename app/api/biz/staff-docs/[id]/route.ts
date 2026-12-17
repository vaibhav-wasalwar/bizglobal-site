import { apiModule } from "@/lib/biz";
import { fail, ok } from "@/lib/api";
import { requireSql } from "@/lib/db";
import { r2Delete } from "@/lib/r2";
import { canEditPrivate, canSeePrivate } from "@/lib/staff";
import { sendDoc } from "@/lib/staff-docs";

type Ctx = { params: Promise<{ id: string }> };

async function find(params: Ctx["params"], need: "view" | "full") {
  const ctx = await apiModule(need, "staff");
  if (ctx instanceof Response) return { error: ctx };
  if (!(await (need === "full" ? canEditPrivate : canSeePrivate)(ctx.me))) return { error: fail("Only the owner, or people they allow, can open staff documents.", 403) };
  const { id } = await params;
  const [doc] = /^[0-9a-f-]{36}$/.test(id) ? await requireSql()`
    SELECT d.id, d.staff_id, d.file_name, d.mime, d.storage, d.file_key, t.name AS doc FROM staff_documents d JOIN staff_doc_types t ON t.id = d.doc_type_id
    WHERE d.id = ${id}::uuid AND d.business_id = ${ctx.biz.id} AND d.status = 'current'` : [];
  if (!doc) return { error: fail("Document not found.", 404) };
  const log = (action: string) => requireSql()`INSERT INTO staff_document_log (business_id, staff_id, doc_name, action, user_id, user_name)
    VALUES (${ctx.biz.id}, ${doc.staff_id}, ${doc.doc}, ${action}, ${ctx.me.id}, ${ctx.me.name || ctx.me.email || "Owner"})`;
  return { doc, log };
}

/** View a document, or download it with ?download=1. */
export async function GET(req: Request, { params }: Ctx) {
  const r = await find(params, "view");
  if (r.error) return r.error;
  const { doc, log } = r;
  const download = new URL(req.url).searchParams.has("download");
  const res = await sendDoc(doc, download);
  if (res.ok) await log(download ? "downloaded" : "viewed");
  return res;
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const r = await find(params, "full");
  if (r.error) return r.error;
  const { doc, log } = r;
  const sql = requireSql();
  try {
    if (doc.storage === "r2") await r2Delete(String(doc.file_key));
    await sql.transaction([
      sql`DELETE FROM staff_document_files WHERE document_id = ${doc.id}`,
      sql`UPDATE staff_documents SET status = 'deleted' WHERE id = ${doc.id}`,
    ]);
    await log("deleted");
  } catch (e) {
    console.error("[staff-docs]", (e as Error).message);
    return fail("Couldn't delete the file. Please try again.", 502);
  }
  return ok();
}
