import { apiModule } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { fail, ok } from "@/lib/api";
import { canEditPrivate } from "@/lib/staff";
import { docFromForm, saveDoc } from "@/lib/staff-docs";

/** Upload (or replace) one staff document. Form fields: staff_id, doc_type_id, file. */
export async function POST(req: Request) {
  const ctx = await apiModule("full", "staff");
  if (ctx instanceof Response) return ctx;
  const { me, biz } = ctx;
  if (!(await canEditPrivate(me))) return fail("Only the owner, or people they allow, can add staff documents.", 403);
  const f = await docFromForm(req);
  if ("error" in f) return f.error;
  const problem = await saveDoc(biz.id, Number(f.form.get("staff_id")) || 0, Number(f.form.get("doc_type_id")) || 0, f.data, f.type, { id: me.id, name: me.name || me.email || "Owner" });
  if (!problem) logActivity(me, "staff", "Added a staff document");
  return problem ?? ok();
}
