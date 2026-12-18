"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type PlanRow = { slug: string; name: string; price_monthly: number; price_yearly: number };
type Cycle = "monthly" | "yearly";
type Checkout = { open: () => void; on: (ev: string, fn: (r: { error?: { description?: string } }) => void) => void };
declare global { interface Window { Razorpay?: new (opts: Record<string, unknown>) => Checkout } }

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** Loads Razorpay Checkout once. */
function loadCheckout() {
  return new Promise<boolean>((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data as T;
}

/** Plan + monthly/yearly picker with a "Pay" button that opens Razorpay (UPI, cards, net banking, wallets). */
export default function PayPlan({ plans, current, currentCycle, label = "Pay" }: { plans: PlanRow[]; current?: string | null; currentCycle?: string | null; label?: string }) {
  const router = useRouter();
  const [plan, setPlan] = useState(plans.find((p) => p.slug === current)?.slug ?? plans[0]?.slug ?? "");
  const [cycle, setCycle] = useState<Cycle>(currentCycle === "yearly" ? "yearly" : "monthly");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const p = plans.find((x) => x.slug === plan);
  const price = p ? (cycle === "yearly" ? p.price_yearly : p.price_monthly) : 0;

  async function pay() {
    setMsg({}); setBusy(true);
    try {
      if (!(await loadCheckout()) || !window.Razorpay) throw new Error("Could not open the payment window. Check your internet and try again.");
      const o = await post<{ key: string; orderId: string; amount: number; currency: string; description: string; business: string; prefill: Record<string, string> }>("/api/pay/order", { plan, cycle });
      const rzp = new window.Razorpay({
        key: o.key, order_id: o.orderId, amount: o.amount, currency: o.currency,
        name: "BizGlobal", description: `${o.description} · ${o.business}`, prefill: o.prefill,
        theme: { color: "#f08a24" },
        modal: { ondismiss: () => setBusy(false) },
        handler: async (r: Record<string, string>) => {
          try {
            const v = await post<{ message: string }>("/api/pay/verify", r);
            setMsg({ ok: v.message });
            router.refresh();
          } catch (e) { setMsg({ err: (e as Error).message }); }
          setBusy(false);
        },
      });
      rzp.on("payment.failed", (r) => { setMsg({ err: r.error?.description || "The payment failed. No money was taken. Please try again." }); setBusy(false); });
      rzp.open();
    } catch (e) {
      setMsg({ err: (e as Error).message }); setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {plans.map((x) => (
          <label key={x.slug} className="pill-radio">
            <input type="radio" name="pay-plan" checked={plan === x.slug} onChange={() => setPlan(x.slug)} /> {x.name}
          </label>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <label className="pill-radio"><input type="radio" name="pay-cycle" checked={cycle === "monthly"} onChange={() => setCycle("monthly")} /> Monthly</label>
        <label className="pill-radio"><input type="radio" name="pay-cycle" checked={cycle === "yearly"} onChange={() => setCycle("yearly")} /> Yearly</label>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" className="app-btn pri" onClick={pay} disabled={busy || !p}>
          {busy ? "Opening…" : `${label} ${rupees(price)}`}
        </button>
        <span className="muted" style={{ fontSize: 13 }}>{p?.name} · {cycle === "yearly" ? "1 year" : "1 month"} · UPI, cards, net banking</span>
      </div>
      {msg.ok && <p style={{ color: "#16a34a", fontWeight: 700, margin: 0 }}>{msg.ok}</p>}
      {msg.err && <p style={{ color: "#dc2626", fontWeight: 600, margin: 0 }}>{msg.err}</p>}
    </div>
  );
}
