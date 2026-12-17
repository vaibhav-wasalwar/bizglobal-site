import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireOwner } from "@/lib/biz";
import { readAccess } from "@/lib/access";
import AccessForm from "../AccessForm";
import { saveManager } from "../actions";

export const metadata = { title: "Change access" };

export default async function EditManager({ params }: { params: Promise<{ id: string }> }) {
  const [{ biz }, { id }] = await Promise.all([requireOwner("team"), params]);
  const [u] = /^\d{1,15}$/.test(id) ? await requireSql()`SELECT id, name, email, phone, active, staff_private, (SELECT jsonb_object_agg(module, level) FROM user_modules WHERE user_id = users.id) AS levels
    FROM users WHERE id = ${id} AND business_id = ${biz.id} AND kind = 'business' AND role <> 'owner'` : [];
  if (!u) notFound();
  return (
    <>
      <div className="app-top"><div><h1>{String(u.name || u.email)}</h1><p className="muted" style={{ margin: 0 }}>Store manager. Changes work from the next page they open.</p></div><Link className="app-btn" href="/app/team">Back to team</Link></div>
      <AccessForm off={biz.off_modules} action={saveManager} person={{ id: Number(u.id), name: String(u.name || ""), email: String(u.email || ""), phone: String(u.phone || ""), active: !!u.active, access: readAccess(u.levels, u.staff_private) }} />
    </>
  );
}
