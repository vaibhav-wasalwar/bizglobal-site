import { redirect } from "next/navigation";
import { staffOrNull } from "@/lib/staff-session";
import StaffLogin from "../StaffLogin";

export const metadata = { title: "Staff login" };

export default async function Login() {
  if (await staffOrNull().catch(() => null)) redirect("/staff");
  return <div className="sa-auth"><div><StaffLogin /></div></div>;
}
