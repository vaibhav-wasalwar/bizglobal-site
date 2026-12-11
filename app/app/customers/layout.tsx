import { requireModule } from "@/lib/biz";

// The BizGlobal team can switch this module off for a business (team panel > Businesses).
export default async function ModuleGate({ children }: { children: React.ReactNode }) {
  await requireModule("customers");
  return children;
}
