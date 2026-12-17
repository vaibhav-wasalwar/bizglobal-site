"use client";
import { useRouter } from "next/navigation";
import { useApi } from "./useApi";
import { ROLE_LABEL, ROLES } from "@/lib/team-roles";

export function AddTeamMember({ managers }: { managers: { id: number; name: string }[] }) {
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
          <select name="role" defaultValue="manager">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
        </label>
      </div>
      <label>Works under (not needed for a manager)
        <select name="manager_id" defaultValue=""><option value="">No manager</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
      </label>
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
