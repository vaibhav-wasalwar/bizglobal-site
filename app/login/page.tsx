import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthShell from "@/components/AuthShell";
import LoginTabs from "@/components/LoginTabs";
import { currentUser } from "@/lib/users";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await currentUser().catch(() => null);
  if (me) redirect("/account");
  const { tab } = await searchParams;
  const initial = tab === "customer" || tab === "team" || tab === "staff" ? tab : "business";
  return (
    <AuthShell>
      <h1>Login</h1>
      <LoginTabs initial={initial} />
    </AuthShell>
  );
}
