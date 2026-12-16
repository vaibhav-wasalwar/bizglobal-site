import { requireModule } from "@/lib/biz";

export default async function ModuleGate({ children }: { children: React.ReactNode }) {
  await requireModule("inventory");
  return children;
}
