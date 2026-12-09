"use client";
import { useState } from "react";
import { useApi } from "./useApi";

export default function InviteStaff() {
  const api = useApi();
  const [code, setCode] = useState("");
  const link = typeof window !== "undefined" && code ? `${window.location.origin}/join?code=${code}` : "";
  return (
    <div>
      <button className="btn btn-primary" disabled={api.busy} onClick={async () => {
        const r = await api.post<{ code: string }>("/api/business/invites", {});
        if (r) setCode(r.code);
      }}>{api.busy ? "Creating…" : "Create invite code"}</button>
      {api.error && <div className="msg err" style={{ marginTop: 12 }}>{api.error}</div>}
      {code && (
        <div style={{ marginTop: 16 }}>
          <div className="code-box">{code}</div>
          <p className="muted" style={{ fontSize: 14, marginTop: 10 }}>
            Share this with your staff member. They open <b>{link}</b> (or go to Login → &quot;I work at a business that invited me&quot;). The code works once and expires in 14 days.
          </p>
        </div>
      )}
    </div>
  );
}
