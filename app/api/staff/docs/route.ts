import { fail, ok } from "@/lib/api";
import { requireSql } from "@/lib/db";
import { docFromForm, saveDoc } from "@/lib/staff-docs";
import { staffOrNull } from "@/lib/staff-session";
import { STAFF_DOC_MB } from "@/lib/portal-text";

/** A staff member sends one of their own documents. Their own phone checks that it is clear (lib/image-check.ts) before it is sent, so nobody has to approve it.
 * Form fields: doc_type_id, file. Only when it is missing or the owner asked for a new one. */
export async function POST(req: Request) {
  const me = await staffOrNull();
  if (!me) return fail("Please log in again.", 401);
  const f = await docFromForm(req, STAFF_DOC_MB * 1048576);
  if ("error" in f) return f.error;
  const type = Number(f.form.get("doc_type_id")) || 0;
  const [have] = await requireSql()`SELECT 1 FROM staff_documents WHERE staff_id = ${me.id} AND doc_type_id = ${type} AND status = 'current' AND check_status <> 'again'`;
  if (have) return fail("This document is already there. To change it, ask your owner.");
  return (await saveDoc(me.business_id, me.id, type, f.data, f.type, { id: null, name: me.name }, true)) ?? ok();
}
