import { requireStaff } from "@/lib/staff-session";
import { Offline } from "../ui";
import Nav from "./Nav";

export default async function StaffApp({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  return <><Offline /><div className="sa-shell"><Nav business={me.business} salary={me.salaryOn} /><main className="sa-main">{children}</main></div></>;
}
