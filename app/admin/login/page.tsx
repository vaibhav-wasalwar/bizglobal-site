import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import AuthShell from "@/components/AuthShell";
import AdminLoginForm from "@/components/AdminLoginForm";
import { COOKIE, verifySession } from "@/lib/auth";

export const metadata: Metadata = { title: "Admin sign in", robots: { index: false } };

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "/admin" } = await searchParams;
  if (await verifySession((await cookies()).get(COOKIE)?.value)) redirect("/admin");
  return (
    <AuthShell>
      <h1>Super admin login</h1>
      <p className="muted">This panel is separate from customer, business and team logins.</p>
      <AdminLoginForm next={next} />
    </AuthShell>
  );
}
