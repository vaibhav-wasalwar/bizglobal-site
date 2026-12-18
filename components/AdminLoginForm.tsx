"use client";
import { useState } from "react";
import PasswordField from "./PasswordField";

export default function AdminLoginForm({ next }: { next: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).catch(() => null);
    if (res?.ok) {
      // Only ever go on to a page of this site (browsers read "/\\evil.com" as another site).
      const to = new URL(next, window.location.origin);
      window.location.href = to.origin === window.location.origin ? to.pathname + to.search : "/admin";
      return;
    }
    const body = await res?.json().catch(() => ({}));
    setError(body?.error || "Could not reach the server. Please try again.");
    setBusy(false);
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label><span>Username <i className="req">*</i></span><input name="username" autoComplete="username" required defaultValue="admin" /></label>
      <label><span>Password <i className="req">*</i></span><PasswordField /></label>
      {error && <div className="msg err">{error}</div>}
      <button className="btn btn-primary auth-btn" disabled={busy}>
        {busy ? "Logging in…" : "Login"}
      </button>
    </form>
  );
}
