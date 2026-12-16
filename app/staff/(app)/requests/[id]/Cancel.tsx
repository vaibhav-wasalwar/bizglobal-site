"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cancelRequest } from "../../../actions";
import { Sheet, useSend } from "../../../ui";

export default function Cancel({ id, what }: { id: number; what: string }) {
  const [open, setOpen] = useState(false), s = useSend(), router = useRouter();
  return (
    <>
      <button className="sa-btn red" onClick={() => setOpen(true)}>Cancel this request</button>
      {open && <Sheet title="Cancel this request?" close={() => setOpen(false)}>
        <p className="mu">Your {what} request will be taken back. You can send a new one later.</p>
        {s.error && <p className="sa-note bad" role="alert">{s.error}</p>}
        <button className="sa-btn bad" disabled={s.busy} onClick={async () => { if (await s.run(() => cancelRequest(id))) router.push("/staff/requests"); }}>{s.busy ? "Cancelling…" : "Yes, cancel it"}</button>
        <button className="sa-btn" onClick={() => setOpen(false)}>Keep it</button>
      </Sheet>}
    </>
  );
}
