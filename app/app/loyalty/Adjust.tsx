"use client";
import { useActionState } from "react";
import { adjustLoyalty, type ActionState } from "../actions";

/** Small "+/-" box to correct a customer's stamps or points. */
export default function Adjust({ id, unit }: { id: number; unit: string }) {
  const [state, run, pending] = useActionState<ActionState, FormData>(adjustLoyalty, {});
  return (
    <form action={run} className="lo-adj">
      <input type="hidden" name="id" value={id} />
      <input name="delta" type="number" placeholder={`± ${unit}`} aria-label={`Add or remove ${unit}`} required />
      <button className="app-btn sm" disabled={pending}>{pending ? "…" : "Adjust"}</button>
      {state.error && <span className="muted" style={{ color: "var(--a-erf)", fontSize: 12.5 }}>{state.error}</span>}
    </form>
  );
}
