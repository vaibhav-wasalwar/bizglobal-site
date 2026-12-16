"use client";
import Link from "next/link";
import { useState } from "react";
import PIcon from "@/components/PIcon";
import { changePin } from "../../../actions";
import { useSend } from "../../../ui";

export default function PinForm() {
  const s = useSend(), [done, setDone] = useState(false);
  if (done) return <div className="sa-emp"><div className="sa-ic"><PIcon name="ok" size={32} /></div><h2>Your new PIN is ready</h2><p className="mu">Other phones that were logged in have been logged out.</p><Link className="sa-btn pri" href="/staff/profile">Back to my profile</Link></div>;
  const pin = (name: string, label: string) => <label>{label}<input name={name} type="password" inputMode="numeric" autoComplete="off" pattern="\d{4}" maxLength={4} required placeholder="••••" style={{ letterSpacing: ".4em", fontSize: "1.3rem" }} /></label>;
  return (
    <form className="sa-form" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await s.run(() => changePin(f))) setDone(true); }}>
      {pin("old", "Your PIN now")}{pin("pin", "New PIN")}{pin("again", "New PIN again")}
      {s.error && <p className="sa-note bad" role="alert">{s.error}</p>}
      <button className="sa-btn pri" disabled={s.busy}>{s.busy ? "Saving…" : "Save new PIN"}</button>
    </form>
  );
}
