import type { Metadata } from "next";
import AuthShell from "@/components/AuthShell";
import { JoinForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Join your business" };

export default async function Join({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return (
    <AuthShell>
      <h1>Join your business</h1>
      <p className="muted">Enter the invite code your manager gave you and create your login.</p>
      <JoinForm code={code} />
    </AuthShell>
  );
}
