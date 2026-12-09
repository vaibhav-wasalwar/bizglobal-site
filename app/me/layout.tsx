import type { Metadata } from "next";
import MeShell from "./Shell";
import { requireCustomer, prettyPhone } from "@/lib/me";

export const metadata: Metadata = { title: "My rewards", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function MeLayout({ children }: { children: React.ReactNode }) {
  const me = await requireCustomer();
  return <MeShell name={me.name} phone={prettyPhone(me.phone)}>{children}</MeShell>;
}
