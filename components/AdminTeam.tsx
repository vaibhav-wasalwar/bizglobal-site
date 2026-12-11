"use client";
import { useRouter } from "next/navigation";
import { useApi } from "./useApi";

export function AddTeamMember() {
  const api = useApi();
  const router = useRouter();
  return (
    <form className="form" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const r = await api.post("/api/admin/team", Object.fromEntries(new FormData(form)));
      if (r) { form.reset(); router.refresh(); }
    }}>
      <div className="row">
        <label>Name<input name="name" required maxLength={120} /></label>
        <label>Email<input name="email" type="email" required /></label>
      </div>
      <div className="row">
        <label>WhatsApp number (optional, for code sign-in)<input name="phone" type="tel" placeholder="98xxxxxxxx" /></label>
        <label>Role
          <select name="role" defaultValue="sales"><option value="sales">Sales</option><option value="support">Support</option><option value="manager">Manager</option><option value="admin">Super admin</option></select>
        </label>
      </div>
      <label>Starting password (min 8 characters; share it with them privately)<input name="password" type="text" required minLength={8} autoComplete="off" /></label>
      {api.error && <div className="msg err">{api.error}</div>}
      <button className="btn btn-primary" disabled={api.busy}>{api.busy ? "Adding…" : "Add team login"}</button>
    </form>
  );
}

export function ToggleActive({ id, active }: { id: number; active: boolean }) {
  const router = useRouter();
  return (
    <button className="btn btn-ghost" style={{ padding: "6px 12px", fontSize: 13 }} onClick={async () => {
      await fetch("/api/admin/team", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, active: !active }) });
      router.refresh();
    }}>{active ? "Switch off" : "Switch on"}</button>
  );
}
