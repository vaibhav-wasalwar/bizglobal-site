import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthShell from "@/components/AuthShell";
import LoginTabs from "@/components/LoginTabs";
import { currentUser } from "@/lib/users";
import { brand } from "@/lib/content";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await currentUser().catch(() => null);
  if (me) redirect("/account");
  const { tab } = await searchParams;
  const initial = tab === "customer" || tab === "team" ? tab : "business";
  return (
    <AuthShell>
      <h1 className="sr-only" style={{ position: "absolute", left: -9999 }}>Sign in to {brand.name}</h1>
      <LoginTabs initial={initial} />
    </AuthShell>
  );
}
