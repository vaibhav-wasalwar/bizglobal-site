import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { logVisit } from "../actions";
import { requireModule } from "@/lib/biz";
import { requireSql } from "@/lib/db";
import { program, progressLine } from "@/lib/loyalty";
import { normalizePhone } from "@/lib/users";

export default async function LogVisit({ searchParams }: { searchParams: Promise<{ phone?: string; scan?: string }> }) {
  const { biz } = await requireModule("customers");
  const { phone = "", scan } = await searchParams;
  const p = program(biz);
  const ph = phone ? normalizePhone(phone) : "";
  const [cur] = ph ? await requireSql()`SELECT name, phone, stamps, points FROM customers WHERE business_id = ${biz.id} AND phone = ${ph}` : [];
  return (
    <div className="app-two">
      <div className="app-card">
        <h1 style={{ fontSize: "1.6rem" }}>Log a visit</h1>
        {scan && <p className="muted" style={{ fontSize: 14 }}>Card scanning with the camera is coming soon. For now, type the number shown on the customer&apos;s card.</p>}
        <ActionForm action={logVisit} submit="Log visit" busyText="Logging…">
          <label>Customer mobile<input name="phone" type="tel" required defaultValue={phone} placeholder="98xxxxxxxx" autoFocus /></label>
          <label>Name (optional)<input name="name" maxLength={120} /></label>
          <label>Bill amount (₹)<input name="amount" type="number" min={0} step={1} inputMode="numeric" placeholder="0" /></label>
          {cur && p.on && <p className="badge g" style={{ justifySelf: "start" }}>{progressLine(p, String(cur.name || "+" + cur.phone), { stamps: Number(cur.stamps), points: Number(cur.points) })}</p>}
          {!p.on ? (
            <p className="muted" style={{ fontSize: 14 }}>Tip: <Link href="/app/loyalty" style={{ textDecoration: "underline" }}>switch on your loyalty card</Link> to stamp cards or give points with every visit.</p>
          ) : p.mode === "stamps" ? (
            <>
              <label>Stamps to add{p.minBill > 0 ? ` (only on bills of ₹${p.minBill}+)` : ""}<input name="stamps" type="number" min={1} max={10} defaultValue={1} /></label>
              <label style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 600 }}>
                <input type="checkbox" name="redeem" style={{ width: "auto" }} /> Redeem reward now ({p.reward}, {p.needed} stamps{p.rewardValue ? `, ₹${p.rewardValue} off` : ""})
              </label>
            </>
          ) : (
            <label>Redeem points (1 point = ₹{p.pointValue}){cur ? ` · has ${cur.points}` : ""}<input name="redeem_points" type="number" min={0} placeholder="0" /></label>
          )}
          <label>Coupon code (optional)<input name="coupon" style={{ textTransform: "uppercase" }} /></label>
        </ActionForm>
      </div>
      <div className="app-card">
        <h2>How it works</h2>
        <ul className="ticks" style={{ color: "var(--a-tx2)" }}>
          <li>New numbers are added to your customer list automatically.</li>
          {p.mode === "points" ? <><li>Each visit earns {p.per100} points per ₹100 spent (after discounts).</li><li>Type how many points to use and they come off the bill.</li></>
            : <><li>Each visit adds a stamp to their loyalty card.</li><li>When the card is full, tick &quot;Redeem reward&quot; on their next visit.</li></>}
          <li>Coupon discounts are taken off the bill and counted in your reports.</li>
        </ul>
      </div>
    </div>
  );
}
