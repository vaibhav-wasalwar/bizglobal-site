import Link from "next/link";
import PIcon from "@/components/PIcon";
import { requireSql } from "@/lib/db";
import { longDay, timeWorked } from "@/lib/staff";
import { requireStaff } from "@/lib/staff-session";
import { today } from "@/lib/portal";
import { initials, phoneText } from "@/lib/portal-text";
import { Head, KV } from "../../bits";
import Menu from "./Menu";

export const metadata = { title: "My profile" };

export default async function Profile() {
  const me = await requireStaff();
  const [[s], [p]] = await Promise.all([requireSql()`SELECT address, emergency_name, emergency_phone, bank_last4, bank_ifsc FROM staff WHERE id = ${me.id}`, requireSql()`SELECT id FROM staff_requests WHERE staff_id = ${me.id} AND kind = 'profile' AND status = 'pending' LIMIT 1`]);
  const rows: [string, string][] = [["Mobile", phoneText(me.phone)]];
  if (me.joined) rows.push(["Joined", longDay(me.joined)], ["Time worked", timeWorked(me.joined, today())]);
  rows.push(["Address", s.address || "Not added"], ["Emergency contact", [s.emergency_name, phoneText(String(s.emergency_phone || ""))].filter(Boolean).join(", ") || "Not added"], ["Bank account", s.bank_last4 ? `••••${s.bank_last4} (${s.bank_ifsc})` : "Not added"]);
  return (
    <>
      <Head title="My profile" back="/staff" />
      <div className="sa-grid">
        <div className="sa-col">
          <section className="sa-card"><div className="sa-hd"><span className="sa-av lg">{initials(me.name)}</span><div><h2 style={{ fontSize: "1.35rem" }}>{me.name}</h2><span className="mu sm">{[me.role, me.business].filter(Boolean).join(" · ")}</span></div></div></section>
          <section className="sa-card"><KV rows={rows} /></section>
          {p ? <Link className="sa-note warn" href={`/staff/requests/${p.id}`}>Your new details are waiting for your owner. Tap to see them.</Link> : me.settings.kinds.profile.on && <Link className="sa-btn" href="/staff/profile/edit"><PIcon name="edit" /> Change my details</Link>}
        </div>
        <section className="sa-card"><Menu jobs={me.jobs} now={me.id} /></section>
      </div>
    </>
  );
}
