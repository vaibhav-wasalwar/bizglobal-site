"use client";
import { useActionState, useState } from "react";
import type { ActionState } from "@/app/app/actions";
import { CYCLES, MODES, nextPeriodStart, periodEnd, planPrice, shortDay } from "@/lib/subscriptions";

type Plan = { id: number; name: string; price_monthly: number; price_yearly: number };
type Props = {
  action: (s: ActionState, f: FormData) => Promise<ActionState>;
  businessId: number; status: string; paidUntil: string | null; today: string;
  plans: Plan[]; planId: number | null; cycle: string; canDiscount: boolean;
};

/** Record-payment form: fills the plan price, and shows what will change before saving. */
export default function PaymentForm({ action, businessId, status, paidUntil, today, plans, planId, cycle: cycle0, canDiscount }: Props) {
  const [state, run, pending] = useActionState(action, {});
  const [plan, setPlan] = useState(String(planId ?? plans[0]?.id ?? ""));
  const [cycle, setCycle] = useState(cycle0);
  const [paidOn, setPaidOn] = useState(today);
  const p = plans.find((x) => String(x.id) === plan) ?? null;
  const list = planPrice(p, cycle);
  const [amount, setAmount] = useState(String(list || ""));
  const [mode, setMode] = useState("upi");
  const amt = Number(amount) || 0;
  const start = /^\d{4}-\d{2}-\d{2}$/.test(paidOn) ? nextPeriodStart(paidOn, paidUntil, status) : today;
  const end = periodEnd(start, cycle);
  const discount = Math.max(0, list - amt);

  if (state.ok) return <div className="msg ok">{state.message} <a href={`/team/payments/${businessId}`}>Record another</a></div>;
  return (
    <form action={run} className="form">
      <input type="hidden" name="business_id" value={businessId} />
      <div className="row">
        <label>Plan<select name="plan_id" value={plan} onChange={(e) => { setPlan(e.target.value); setAmount(String(planPrice(plans.find((x) => String(x.id) === e.target.value), cycle) || "")); }}>
          {plans.map((x) => <option key={x.id} value={x.id}>{x.name} · ₹{x.price_monthly}/month</option>)}
        </select></label>
        <label>Billing<select name="cycle" value={cycle} onChange={(e) => { setCycle(e.target.value); setAmount(String(planPrice(p, e.target.value) || "")); }}>
          {CYCLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></label>
      </div>
      <div className="row">
        <label>Amount received (₹)<input name="amount" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label>Paid on<input name="paid_on" type="date" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></label>
      </div>
      {discount > 0 && (
        <div className={`msg ${canDiscount ? "ok" : "err"}`} style={{ margin: 0 }}>
          ₹{discount.toLocaleString("en-IN")} less than the plan price (₹{list.toLocaleString("en-IN")}).{canDiscount ? " It will be saved as a discount." : " Your role can't give discounts; enter the full amount or ask the super admin."}
        </div>
      )}
      <div>
        <label style={{ marginBottom: 6, display: "block" }}>Payment mode</label>
        <div className="chips" style={{ margin: 0 }}>
          {MODES.map(([k, l]) => (
            <label key={k} className="pill-radio"><input type="radio" name="mode" value={k} checked={mode === k} onChange={() => setMode(k)} style={{ display: "none" }} />{l}</label>
          ))}
        </div>
      </div>
      <label>{mode === "cash" ? "Reference (optional)" : mode === "cheque" ? "Cheque number" : "UPI ref / UTR number"}<input name="reference" maxLength={120} placeholder={mode === "upi" ? "12-digit UPI reference" : ""} /></label>
      <label>Note (optional)<textarea name="note" rows={2} maxLength={1000} /></label>
      <div className="m5-note">
        After saving: {status === "trial" ? <>status <b>Trial → Active</b>, </> : null}plan <b>{p?.name ?? "–"}</b>, paid period <b>{shortDay(start)} → {shortDay(end)}</b>, a receipt number is made{status === "trial" ? " and the lead is marked Won" : ""}.
      </div>
      {state.error && <div className="msg err">{state.error}</div>}
      <button className="app-btn pri" disabled={pending} style={{ justifyContent: "center" }}>{pending ? "Saving…" : `Save payment${amt ? ` of ₹${amt.toLocaleString("en-IN")}` : ""}`}</button>
    </form>
  );
}
