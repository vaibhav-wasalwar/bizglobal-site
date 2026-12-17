import { requireModule } from "@/lib/biz";

// The sales report reads POS bills, so it is switched on and off together with POS & billing.
export default async function ModuleGate({ children }: { children: React.ReactNode }) {
  await requireModule("sales");
  return children;
}
