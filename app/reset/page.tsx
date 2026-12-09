import type { Metadata } from "next";
import AuthShell from "@/components/AuthShell";
import { ResetForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Set a new password", robots: { index: false } };

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <AuthShell>
      <h1>Set a new password</h1>
      <ResetForm token={token} />
    </AuthShell>
  );
}
