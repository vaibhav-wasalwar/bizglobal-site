import type { Metadata } from "next";
import Shell from "./Sidebar";
import { requireBusiness } from "@/lib/biz";
import { waitingCount } from "@/lib/portal";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { me, biz } = await requireBusiness();
  const requests = await waitingCount(biz.id, me.id);
  return <Shell bizName={biz.name} newOrders={biz.new_orders} requests={requests} off={biz.off_modules}>{children}</Shell>;
}
