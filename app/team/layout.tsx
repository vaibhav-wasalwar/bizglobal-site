import type { Metadata } from "next";
import TeamShell from "./Shell";
import { canView, MODULE_PERMS, requireTeam, roleLabel } from "@/lib/team";

export const metadata: Metadata = { title: "Team workspace", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const { me, perms } = await requireTeam();
  const allowed = MODULE_PERMS.filter((p) => canView(perms, p.key)).map((p) => p.key);
  return <TeamShell name={me.name} roleLabel={roleLabel(me.role)} viaAdmin={me.viaAdmin} allowed={allowed}>{children}</TeamShell>;
}
