import { requireSql } from "@/lib/db";
import { requireStaff } from "@/lib/staff-session";
import { when } from "@/lib/portal-text";
import { Empty, Head, Row } from "../../bits";
import MarkRead from "./MarkRead";

export const metadata = { title: "Notifications" };

export default async function Notices() {
  const me = await requireStaff();
  const rows = await requireSql()`SELECT id, icon, title, body, href, read_at, created_at FROM staff_notices WHERE staff_id = ${me.id} ORDER BY created_at DESC LIMIT 50`;
  return (
    <>
      <Head title="Notifications" back="/staff" />
      {rows.length === 0 ? <Empty icon="bell" title="Nothing new" text="Answers to your requests and new salary slips will show here." /> : (
        <section className="sa-card sa-narrow"><ul className="sa-list">{rows.map((n) => (
          <li key={n.id}><Row href={String(n.href).startsWith("/staff") ? String(n.href) : "/staff"} icon={String(n.icon)} title={String(n.title)} sub={<>{String(n.body)}{n.body && <br />}{when(n.created_at)}</>}>{!n.read_at && <span className="sa-bg o">New</span>}</Row></li>
        ))}</ul></section>
      )}
      {rows.some((n) => !n.read_at) && <MarkRead />}
    </>
  );
}
