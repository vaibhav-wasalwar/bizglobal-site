import type { Metadata } from "next";
import AuthShell from "@/components/AuthShell";
import { ForgotForm } from "@/components/AuthForms";
import { brand } from "@/lib/content";

export const metadata: Metadata = { title: "Forgot password" };

export default async function Forgot({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  const k = kind === "team" ? "team" : "business";
  return (
    <AuthShell>
      <h1>Forgot password?</h1>
      <p className="muted">Enter the email of your {k === "team" ? `${brand.name} team` : "business"} login and we&apos;ll send you a reset link.</p>
      <ForgotForm kind={k} />
    </AuthShell>
  );
}
