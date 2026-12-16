import { fail } from "@/lib/api";
import { requireSql } from "@/lib/db";
import { sendDoc } from "@/lib/staff-docs";
import { staffOrNull } from "@/lib/staff-session";

/** A staff member opens one of their own documents. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await staffOrNull();
  if (!me) return fail("Please log in again.", 401);
  const { id } = await params;
  const [doc] = /^[0-9a-f-]{36}$/.test(id) ? await requireSql()`SELECT id, file_name, mime, storage, file_key FROM staff_documents WHERE id = ${id}::uuid AND staff_id = ${me.id} AND status = 'current'` : [];
  return doc ? sendDoc(doc, false) : fail("Document not found.", 404);
}
