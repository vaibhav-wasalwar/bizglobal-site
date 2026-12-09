"use client";
import { useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/app/app/actions";

/** A form wired to a server action, with a status message and optional reset on success. */
export default function ActionForm({
  action, submit, children, resetOnSuccess = true, busyText = "Saving…",
}: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  submit: string; children: React.ReactNode; resetOnSuccess?: boolean; busyText?: string;
}) {
  const [state, run, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok && resetOnSuccess) ref.current?.reset(); }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={run} className="form">
      {children}
      {state.error && <div className="msg err">{state.error}</div>}
      {state.ok && state.message && <div className="msg ok">{state.message}</div>}
      <button className="app-btn pri" disabled={pending} style={{ justifyContent: "center" }}>{pending ? busyText : submit}</button>
    </form>
  );
}
