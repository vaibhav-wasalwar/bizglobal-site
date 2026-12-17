"use client";
import { endShift } from "./actions";

/** Brings someone back early, or cancels a shift that has not started. Asks first. */
export default function EndShift({ id, running, name, to }: { id: number; running: boolean; name: string; to: string }) {
  const ask = running ? `Bring ${name} back to ${to} now?` : `Cancel this shift? ${name} will stay at ${to}.`;
  return (
    <form action={endShift} data-save onSubmit={(e) => { if (!window.confirm(ask)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} /><button className="app-btn sm">{running ? "Bring back now" : "Cancel shift"}</button>
    </form>
  );
}
