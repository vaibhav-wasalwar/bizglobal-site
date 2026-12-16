import { apiBusiness } from "@/lib/biz";
import { fail, ok } from "@/lib/api";
import { canSeePrivate } from "@/lib/staff";
import { docFromForm, saveDoc } from "@/lib/staff-docs";

/** Upload (or replace) one staff document. Form fields: staff_id, doc_type_id, file. */
export async function POST(req: Request) {
  const ctx = await apiBusiness("staff");
  if (!ctx) return fail("Please sign in again.", 401);
  const { me, biz } = ctx;
  if (!(await canSeePrivate(me))) return fail("Only the owner, or people they allow, can add staff documents.", 403);
  const f = await docFromForm(req);
  if ("error" in f) return f.error;
  const problem = await saveDoc(biz.id, Number(f.form.get("staff_id")) || 0, Number(f.form.get("doc_type_id")) || 0, f.data, f.type, { id: me.id, name: me.name || me.email || "Owner" });
  return problem ?? ok();
}
