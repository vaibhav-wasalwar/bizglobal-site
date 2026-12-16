import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { requireStaff } from "@/lib/staff-session";
import { Head } from "../../../bits";
import EditForm from "./EditForm";

export const metadata = { title: "Change my details" };

export default async function Edit() {
  const me = await requireStaff();
  if (!me.settings.kinds.profile.on) redirect("/staff/profile");
  const [s] = await requireSql()`SELECT address, emergency_name, emergency_phone, bank_last4, bank_ifsc FROM staff WHERE id = ${me.id}`;
  return <><Head title="Change my details" back="/staff/profile" /><div className="sa-narrow"><EditForm phone={me.phone.replace(/^91(?=\d{10}$)/, "")} address={String(s.address)} ename={String(s.emergency_name)} ephone={String(s.emergency_phone).replace(/^91(?=\d{10}$)/, "")} last4={String(s.bank_last4)} ifsc={String(s.bank_ifsc)} /></div></>;
}
