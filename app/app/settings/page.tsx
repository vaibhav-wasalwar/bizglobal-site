import ActionForm from "@/components/ActionForm";
import { saveSettings } from "../actions";
import { requireBusiness } from "@/lib/biz";

export default async function Settings() {
  const { me, biz } = await requireBusiness();
  return (
    <>
      <div className="app-top"><div><h1>Business settings</h1></div></div>
      <div className="app-card" style={{ maxWidth: 640 }}>
        {me.role !== "owner" && <p className="muted">Only the owner can change these.</p>}
        <ActionForm action={saveSettings} submit="Save settings" resetOnSuccess={false}>
          <label>Business name<input name="name" defaultValue={biz.name} required maxLength={160} /></label>
          <label>City<input name="city" defaultValue={biz.city} maxLength={80} /></label>
          <label>Google review link
            <input name="google_review_url" defaultValue={biz.google_review_url} placeholder="https://g.page/r/..." />
            <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>In Google Business Profile, choose &quot;Ask for reviews&quot; and copy the link.</span>
          </label>
          <label style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 600 }}>
            <input type="checkbox" name="setup_qr_printed" defaultChecked={biz.setup_qr_printed} style={{ width: "auto" }} /> I&apos;ve printed and put up my feedback QR code
          </label>
        </ActionForm>
      </div>
    </>
  );
}
