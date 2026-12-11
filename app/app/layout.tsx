import type { Metadata } from "next";
import Shell from "./Sidebar";
import { requireBusiness } from "@/lib/biz";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { biz } = await requireBusiness();
  return <Shell bizName={biz.name} newOrders={biz.new_orders} off={biz.off_modules}>{children}</Shell>;
}
