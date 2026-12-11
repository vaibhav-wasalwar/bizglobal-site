"use client";
import { useActionState, useState } from "react";
import { BIZ_MODULES, TEMPLATES } from "@/lib/modules";
import type { ActionState } from "@/app/app/actions";

export default function ModuleSwitches({ id, off, editable, action }: {
  id: number; off: string[]; editable: boolean; action: (s: ActionState, f: FormData) => Promise<ActionState>;
}) {
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(BIZ_MODULES.map((m) => [m.key, !off.includes(m.key)])));
  const [state, run, pending] = useActionState(action, {});
  const count = Object.values(on).filter(Boolean).length;
  return (
    <form action={run}>
      <input type="hidden" name="id" value={id} />
      {editable && (
        <div className="chips" style={{ alignItems: "center" }}>
          <span className="muted" style={{ fontSize: 14 }}>Quick set:</span>
          {TEMPLATES.map((t) => (
            <button type="button" key={t.key} onClick={() => setOn(Object.fromEntries(BIZ_MODULES.map((m) => [m.key, (t.modules as readonly string[]).includes(m.key)])))}>
              {t.label} · {t.modules.length}
            </button>
          ))}
        </div>
      )}
      <div className="mod-switches">
        {BIZ_MODULES.map((m) => (
          <label key={m.key} className={`mod-switch${on[m.key] ? " on" : ""}`}>
            <span>{m.label}</span>
            <input type="checkbox" name={`m.${m.key}`} checked={on[m.key]} disabled={!editable}
              onChange={(e) => setOn({ ...on, [m.key]: e.target.checked })} />
            <i aria-hidden />
          </label>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 13.5, margin: "12px 0" }}>{count} of {BIZ_MODULES.length} on. Dashboard, Alerts, Settings and Team are always on. A switched-off module disappears from the business&apos;s menu and its pages are blocked.</p>
      {state.error && <div className="msg err">{state.error}</div>}
      {state.ok && state.message && <div className="msg ok">{state.message}</div>}
      {editable && <button className="app-btn pri" disabled={pending}>{pending ? "Saving…" : "Save modules"}</button>}
    </form>
  );
}
