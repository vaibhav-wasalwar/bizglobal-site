"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/app/app/actions";

/** A form wired to a server action, with a status message and optional reset on success. */
export default function ActionForm({
  action, submit, children, resetOnSuccess = true, busyText = "Saving…", keep = false,
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  submit: string; children: React.ReactNode; resetOnSuccess?: boolean; busyText?: string;
  keep?: boolean; // keep what was typed when the action returns an error (React empties the form otherwise)
}) {
  const [state, run, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok && resetOnSuccess) ref.current?.reset(); }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={run} className="form" onSubmit={keep ? (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); } : undefined}>
      {children}
      {state.error && <div className="msg err">{state.error}</div>}
      {state.ok && state.message && <div className="msg ok">{state.message}</div>}
      <button className="app-btn pri" disabled={pending} style={{ justifyContent: "center" }}>{pending ? busyText : submit}</button>
    </form>
  );
}
