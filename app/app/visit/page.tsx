import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { logVisit } from "../actions";
import { requireBusiness } from "@/lib/biz";

export default async function LogVisit({ searchParams }: { searchParams: Promise<{ phone?: string; scan?: string }> }) {
  const { biz } = await requireBusiness();
  const { phone = "", scan } = await searchParams;
  return (
    <div className="app-two">
      <div className="app-card">
        <h1 style={{ fontSize: "1.6rem" }}>Log a visit</h1>
        {scan && <p className="muted" style={{ fontSize: 14 }}>Card scanning with the camera is coming soon. For now, type the number shown on the customer&apos;s card.</p>}
        <ActionForm action={logVisit} submit="Log visit" busyText="Logging…">
          <label>Customer mobile<input name="phone" type="tel" required defaultValue={phone} placeholder="98xxxxxxxx" autoFocus /></label>
          <label>Name (optional)<input name="name" maxLength={120} /></label>
          <label>Bill amount (₹)<input name="amount" type="number" min={0} step={1} inputMode="numeric" placeholder="0" /></label>
          {biz.stamps_needed > 0 ? (
            <>
              <label>Stamps to add<input name="stamps" type="number" min={1} max={10} defaultValue={1} /></label>
              <label style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 600 }}>
                <input type="checkbox" name="redeem" style={{ width: "auto" }} /> Redeem reward now ({biz.reward_text}, {biz.stamps_needed} stamps)
              </label>
            </>
          ) : (
            <p className="muted" style={{ fontSize: 14 }}>Tip: <Link href="/app/loyalty" style={{ textDecoration: "underline" }}>set up your loyalty card</Link> to stamp cards with every visit.</p>
          )}
          <label>Coupon code (optional)<input name="coupon" style={{ textTransform: "uppercase" }} /></label>
        </ActionForm>
      </div>
      <div className="app-card">
        <h2>How it works</h2>
        <ul className="ticks" style={{ color: "#c9cfdd" }}>
          <li>New numbers are added to your customer list automatically.</li>
          <li>Each visit adds stamps to their loyalty card.</li>
          <li>When the card is full, tick &quot;Redeem reward&quot; on their next visit.</li>
          <li>Coupon discounts are taken off the bill and counted in your reports.</li>
        </ul>
      </div>
    </div>
  );
}
