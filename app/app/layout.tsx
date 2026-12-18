import type { Metadata } from "next";
import Shell from "./Sidebar";
import { openBusiness } from "@/lib/biz";
import { waitingCount } from "@/lib/portal";
import { canOpen } from "@/lib/access";
import { planLock } from "@/lib/plan-lock";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, biz } = await openBusiness();
  const locked = !!planLock(biz); // each page checks this too (requireBusiness)
  const requests = !locked && canOpen(me, biz.off_modules, "staff") ? await waitingCount(biz.id, me.id) : 0;
  return <Shell locked={locked} bizName={biz.name} newOrders={biz.new_orders} requests={requests} off={biz.off_modules} me={{ name: me.name, role: me.role, access: me.access }}>{children}</Shell>;
}
