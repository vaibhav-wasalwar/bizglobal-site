"use client";
import Link from "next/link";
import { useState } from "react";
import PIcon from "@/components/PIcon";
import { sendRequest } from "../../../actions";
import { useSend } from "../../../ui";

export default function EditForm({ phone, address, ename, ephone, last4, ifsc }: { phone: string; address: string; ename: string; ephone: string; last4: string; ifsc: string }) {
  const s = useSend(), [sent, setSent] = useState(false);
  if (sent) return <div className="sa-emp"><div className="sa-ic"><PIcon name="ok" size={32} /></div><h2>Sent to your owner</h2><p className="mu">Your new details are saved after your owner checks them.</p><Link className="sa-btn pri" href="/staff/profile">Back to my profile</Link></div>;
  return (
    <form className="sa-form" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await s.run(() => sendRequest(f))) setSent(true); }}>
      <input type="hidden" name="kind" value="profile" />
      <label>Mobile number<input name="phone" type="tel" inputMode="tel" defaultValue={phone} maxLength={16} required /></label>
      <label>Address<textarea name="address" defaultValue={address} maxLength={300} rows={2} /></label>
      <div className="sa-two"><label>Emergency contact<input name="emergency_name" defaultValue={ename} maxLength={80} placeholder="Name" /></label><label>Their number<input name="emergency_phone" type="tel" inputMode="tel" defaultValue={ephone} maxLength={16} /></label></div>
      <label>Bank account number<input name="account" inputMode="numeric" autoComplete="off" maxLength={22} placeholder={last4 ? `••••${last4} (leave empty to keep it)` : "Full account number"} /></label>
      <label>IFSC code<input name="ifsc" autoComplete="off" autoCapitalize="characters" maxLength={11} defaultValue={ifsc} placeholder="SBIN0001234" /></label>
      <p className="sa-note">Your owner checks every change before it is saved. After a new mobile number is approved, you log in with that number.</p>
      {s.error && <p className="sa-note bad" role="alert">{s.error}</p>}
      <button className="sa-btn pri" disabled={s.busy}>{s.busy ? "Sending…" : "Send request"}</button>
    </form>
  );
}
