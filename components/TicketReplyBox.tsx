"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import type { ActionState } from "@/app/app/actions";

type Props = {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  ticketId: number; team: boolean;
};

/** Reply box. For the team: reply to the business or write an internal note, and choose the status after sending. */
export default function ReplyBox({ action, ticketId, team }: Props) {
  const [state, run, pending] = useActionState(action, {});
  const [kind, setKind] = useState("reply");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  const note = kind === "internal";
  return (
    <form ref={ref} action={run} className="form" style={{ gap: 10 }}>
      <input type="hidden" name="ticket_id" value={ticketId} />
      {team && (
        <div className="chips" style={{ margin: 0 }}>
          <label className="pill-radio"><input type="radio" name="kind" value="reply" checked={!note} onChange={() => setKind("reply")} style={{ display: "none" }} />Reply to business</label>
          <label className="pill-radio"><input type="radio" name="kind" value="internal" checked={note} onChange={() => setKind("internal")} style={{ display: "none" }} />Internal note</label>
        </div>
      )}
      <textarea name="body" rows={4} maxLength={5000} required
        placeholder={!team ? "Write your reply…" : note ? "Only the team sees this note…" : "Write a reply to the business…"}
        style={note ? { borderColor: "rgba(250,204,21,.6)" } : undefined} />
      <div className="row-between" style={{ gap: 10, flexWrap: "wrap" }}>
        {team && !note ? (
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>After sending
            <select name="then" defaultValue="waiting" style={{ width: "auto" }}>
              <option value="waiting">Waiting on business</option>
              <option value="in_progress">Keep in progress</option>
              <option value="solved">Mark solved</option>
            </select>
          </label>
        ) : <span />}
        <button className="app-btn pri" disabled={pending}>{pending ? "Sending…" : note ? "Add note" : "Send"}</button>
      </div>
      {state.error && <div className="msg err">{state.error}</div>}
      {state.ok && state.message && <div className="msg ok">{state.message}</div>}
    </form>
  );
}
