import { randomUUID } from "node:crypto";
import { fail } from "./api";
import { requireSql } from "./db";
import { r2Config, r2Delete, r2Get, r2Put } from "./r2";
import { MAX_DOC_BYTES, sniffDoc } from "./staff";

type Who = { id: number | null; name: string };

/** Reads the uploaded file from a form, or the problem to show. max = the biggest file allowed, in bytes. */
export async function docFromForm(req: Request, max = MAX_DOC_BYTES): Promise<{ form: FormData; data: Uint8Array; type: { mime: string; ext: string } } | { error: Response }> {
  const tooBig = () => ({ error: fail(`This file is bigger than ${max / 1048576} MB. Please choose a smaller one.`, 413) });
  if (Number(req.headers.get("content-length") || 0) > max + 100_000) return tooBig();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File) || !file.size) return { error: fail("Choose a file first.") };
  if (file.size > max) return tooBig();
  const data = new Uint8Array(await file.arrayBuffer());
  const type = sniffDoc(data);
  if (!type) return { error: fail("Only photos (JPG, PNG, WebP) and PDF files can be uploaded.") };
  return { form, data, type };
}

/** Saves a staff document and replaces the one before it. checked = sent from the staff app, where the phone checked that it is clear. */
export async function saveDoc(bizId: number, staffId: number, typeId: number, data: Uint8Array, type: { mime: string; ext: string }, who: Who, checked = false): Promise<Response | null> {
  const sql = requireSql();
  const [target] = await sql`SELECT s.name AS staff, t.name AS doc FROM staff s JOIN staff_doc_types t ON t.business_id = s.business_id
    WHERE s.id = ${staffId} AND t.id = ${typeId} AND t.active AND s.business_id = ${bizId}`;
  if (!target) return fail("Staff member or document not found.", 404);
  const id = randomUUID();
  const key = r2Config() ? `staff/${bizId}/${staffId}/${id}` : "";
  const name = `${target.staff} - ${target.doc}.${type.ext}`;
  const [old] = await sql`SELECT id, storage, file_key FROM staff_documents WHERE staff_id = ${staffId} AND doc_type_id = ${typeId} AND status = 'current'`;
  try {
    if (key) await r2Put(key, data);
    await sql.transaction([
      sql`DELETE FROM staff_document_files WHERE document_id = ${old?.id ?? null}`,
      sql`UPDATE staff_documents SET status = 'replaced' WHERE id = ${old?.id ?? null}`,
      sql`INSERT INTO staff_documents (id, business_id, staff_id, doc_type_id, file_name, mime, size_bytes, storage, file_key, uploaded_by, uploaded_by_name)
          VALUES (${id}, ${bizId}, ${staffId}, ${typeId}, ${name}, ${type.mime}, ${data.length}, ${key ? "r2" : "db"}, ${key}, ${who.id}, ${who.name})`,
      ...(checked ? [sql`UPDATE staff_documents SET check_status = 'ok', checked_by_name = 'Automatic check' WHERE id = ${id}`] : []),
      ...(key ? [] : [sql`INSERT INTO staff_document_files (document_id, data) VALUES (${id}, decode(${Buffer.from(data).toString("base64")}, 'base64'))`]),
      sql`INSERT INTO staff_document_log (business_id, staff_id, doc_name, action, user_id, user_name) VALUES (${bizId}, ${staffId}, ${target.doc}, ${old ? "replaced" : "uploaded"}, ${who.id}, ${who.name})`,
    ]);
  } catch (e) {
    console.error("[staff-docs]", (e as Error).message);
    if (key) await r2Delete(key).catch(() => {});
    return fail("Couldn't save the file. Please try again.", 500);
  }
  if (old?.storage === "r2") await r2Delete(String(old.file_key)).catch((e) => console.error("[staff-docs] old file not removed:", old.file_key, (e as Error).message));
  return null;
}

/** Sends a document's file. Streamed through the server, so there is never a shareable link. */
export async function sendDoc(doc: Record<string, unknown>, download: boolean): Promise<Response> {
  let data: Uint8Array;
  try {
    if (doc.storage === "r2") data = await r2Get(String(doc.file_key));
    else {
      const [f] = await requireSql()`SELECT encode(data, 'base64') AS b64 FROM staff_document_files WHERE document_id = ${doc.id}`;
      if (!f) return fail("The file is missing. Please upload it again.", 404);
      data = Buffer.from(String(f.b64), "base64");
    }
  } catch (e) {
    console.error("[staff-docs]", (e as Error).message);
    return fail("Couldn't open the file. Please try again.", 502);
  }
  return new Response(data as BodyInit, { headers: {
    "Content-Type": String(doc.mime), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(String(doc.file_name)).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`,
  } });
}
