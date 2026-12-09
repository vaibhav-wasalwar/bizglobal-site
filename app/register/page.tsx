import type { Metadata } from "next";
import AuthShell from "@/components/AuthShell";
import { RegisterForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Register your business" };

export default function Register() {
  return (
    <AuthShell wide>
      <h1>Register your business</h1>
      <p className="muted">Create your owner account. You can invite your staff after signing in.</p>
      <RegisterForm />
    </AuthShell>
  );
}
