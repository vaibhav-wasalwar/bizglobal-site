"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Receipt, { type ReceiptData } from "./Receipt";

type Item = { id: number; category_id: number | null; name: string; price: number; gst_rate: number; veg: boolean; available: boolean; stock: number | null };
type Line = { key: string; id?: number; name: string; price: number; qty: number; gst_rate?: number };
type Totals = { subtotal: number; discount: number; taxable: number; gst: number; total: number };
type Bill = { id: number; bill_no: number; customer_name: string; phone: string; table_name: string; total: string; payment_mode: string; status: string; created_at: string };

const rs = (x: number) => `₹${(Math.round(x * 100) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const EMPTY: Totals = { subtotal: 0, discount: 0, taxable: 0, gst: 0, total: 0 };

async function api<T>(url: string, body?: unknown): Promise<T & { error?: string }> {
  const res = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return res.json().catch(() => ({ error: "Something went wrong." }));
}

type Loy = { on: boolean; mode: string; needed: number; pointValue: number; customer: string | null; balance: { stamps: number; points: number } | null; stampsEarned: number; pointsEarned: number; pointsRedeemed: number; redeemed: boolean };

export default function Pos({ today, inclusive, loyalty, categories, items, tables }: {
  today: string; inclusive: boolean; loyalty: "" | "stamps" | "points"; categories: { id: number; name: string }[]; items: Item[]; tables: string[];
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<number | 0>(0);
  const [cart, setCart] = useState<Line[]>([]);
  const [form, setForm] = useState({ table_name: "", payment_mode: "cash", phone: "", name: "", coupon: "", extra_discount: "", redeem: false, redeem_points: "" });
  const [orderId, setOrderId] = useState<number | null>(null);
  const [totals, setTotals] = useState<Totals>(EMPTY);
  const [loy, setLoy] = useState<Loy | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [day, setDay] = useState(today);
  const [bills, setBills] = useState<{ bills: Bill[]; totals: { count: number; total: number; gst: number; byMode: Record<string, number> } } | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  // A saved bill reopened to add items (same bill number).
  const [editing, setEditing] = useState<{ id: number; bill_no: number; coupon: string; reward: boolean; points: number } | null>(null);

  // An order sent from the kitchen board to be billed.
  useEffect(() => {
    const raw = sessionStorage.getItem("bg_bill_order");
    if (!raw) return;
    sessionStorage.removeItem("bg_bill_order");
    try {
      const o = JSON.parse(raw);
      setOrderId(o.id);
      setCart(o.items.map((i: { item_id: number | null; name: string; price: number; qty: number }, n: number) =>
        ({ key: `o${n}`, id: i.item_id ?? undefined, name: i.name, price: Number(i.price), qty: Number(i.qty) })));
      setForm((f) => ({ ...f, table_name: o.table_name || "", phone: o.phone || "", name: o.customer_name || "" }));
    } catch { /* ignore */ }
  }, []);

  const loadBills = useCallback(async () => setBills(await api(`/api/biz/bills?from=${day}&to=${day}`)), [day]);
  useEffect(() => { loadBills(); }, [loadBills]);

  const payload = useMemo(() => ({
    items: cart.map((l) => (l.id ? { id: l.id, qty: l.qty, price: l.price } : { name: l.name, price: l.price, qty: l.qty, gst_rate: l.gst_rate ?? 0 })),
    ...form, extra_discount: Number(form.extra_discount) || 0, redeem_points: Number(form.redeem_points) || 0, order_id: orderId ?? undefined,
  }), [cart, form, orderId]);

  useEffect(() => {
    if (!cart.length) { setTotals(EMPTY); setErr(""); setLoy(null); return; }
    const t = setTimeout(async () => {
      const r = await api<{ totals: Totals; loyalty: Loy }>(editing ? `/api/biz/bills/${editing.id}` : "/api/biz/bills", { ...payload, preview: true });
      if (r.error) setErr(r.error); else { setErr(""); setTotals(r.totals); setLoy(r.loyalty); }
    }, 250);
    return () => clearTimeout(t);
  }, [payload, cart.length, editing]);

  const shown = items.filter((i) => (!cat || i.category_id === cat) && i.name.toLowerCase().includes(q.toLowerCase()));
  const add = (i: Item) => {
    if (!i.available) return;
    setCart((c) => {
      const ex = c.find((l) => l.id === i.id);
      return ex ? c.map((l) => (l === ex ? { ...l, qty: l.qty + 1 } : l)) : [...c, { key: `i${i.id}`, id: i.id, name: i.name, price: i.price, qty: 1 }];
    });
  };
  const bump = (key: string, d: number) => setCart((c) => c.map((l) => (l.key === key ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0));
  const [cust, setCust] = useState<{ name: string; price: string; gst: string } | null>(null);
  const [custErr, setCustErr] = useState("");
  const addCustom = () => {
    if (!cust) return;
    const name = cust.name.trim().slice(0, 120), price = Number(cust.price), gst = Number(cust.gst || 0);
    if (!name) return setCustErr("Enter the item name.");
    if (cust.price === "" || !(price >= 0)) return setCustErr("Enter a valid price.");
    if (!(gst >= 0 && gst <= 28)) return setCustErr("GST should be between 0 and 28.");
    setCart((c) => [...c, { key: `c${Date.now()}`, name, price, qty: 1, gst_rate: gst }]);
    setCust(null); setCustErr("");
  };
  const [cancelId, setCancelId] = useState<number | null>(null);
  const clear = () => { setCart([]); setOrderId(null); setEditing(null); setForm({ table_name: "", payment_mode: "cash", phone: "", name: "", coupon: "", extra_discount: "", redeem: false, redeem_points: "" }); };

  async function save() {
    setBusy(true); setMsg("");
    const r = await api<{ id: number; bill_no: number; reward: string }>(editing ? `/api/biz/bills/${editing.id}` : "/api/biz/bills", payload);
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    setMsg(`Bill #${r.bill_no} ${editing ? "updated" : "saved"}.${r.reward ? ` ${r.reward}.` : ""}`);
    clear();
    loadBills();
    router.refresh();
    openReceipt(r.id);
  }
  async function kitchen() {
    setBusy(true);
    const r = await api<{ order_id: number }>("/api/biz/orders", { ...payload, items: payload.items });
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    clear();
    router.push("/app/orders");
  }
  async function reopen(b: Bill) {
    if (cart.length && !editing && !orderId) { setErr("Save or clear the current bill first, then add items to the old bill."); return; }
    setMsg(""); setErr("");
    const r = await api<{ bill: { id: number; bill_no: number; customer_name: string; phone: string; table_name: string; payment_mode: string; coupon_code: string; extra_discount: number; reward_redeemed: boolean; points_redeemed: number };
      items: { item_id: number | null; name: string; price: number; qty: number; gst_rate: number }[] }>(`/api/biz/bills/${b.id}?edit=1`);
    if (r.error) { setErr(r.error); return; }
    const x = r.bill;
    setOrderId(null);
    setEditing({ id: x.id, bill_no: x.bill_no, coupon: x.coupon_code, reward: x.reward_redeemed, points: x.points_redeemed });
    setCart(r.items.map((i, k) => (i.item_id ? { key: `i${i.item_id}`, id: i.item_id, name: i.name, price: i.price, qty: i.qty }
      : { key: `b${k}`, name: i.name, price: i.price, qty: i.qty, gst_rate: i.gst_rate })));
    setForm({ table_name: x.table_name, payment_mode: x.payment_mode, phone: x.phone, name: x.customer_name, coupon: x.coupon_code,
      extra_discount: x.extra_discount ? String(x.extra_discount) : "", redeem: false, redeem_points: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function openReceipt(id: number) { setReceipt(await api<ReceiptData>(`/api/biz/bills/${id}`)); }
  async function cancel(b: Bill) {
    if (cancelId !== b.id) { setCancelId(b.id); setTimeout(() => setCancelId((c) => (c === b.id ? null : c)), 4000); return; }
    setCancelId(null);
    const r = await api(`/api/biz/bills/${b.id}/cancel`, {});
    if (r.error) { setMsg(""); setErr(r.error); } else setMsg(`Bill #${b.bill_no} cancelled. Stamps, points, coupon use and stock were put back.`);
    loadBills();
  }
  function exportCsv() {
    if (!bills) return;
    const rows = [["bill_no", "time", "customer", "phone", "table", "mode", "total", "status"],
      ...bills.bills.map((b) => [b.bill_no, new Date(b.created_at).toLocaleString("en-IN"), b.customer_name, b.phone, b.table_name, b.payment_mode, b.total, b.status])];
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `bills-${day}.csv`;
    a.click();
  }
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  return (
    <>
      <div className="app-top"><div><h1>POS &amp; billing</h1><p className="muted" style={{ margin: 0 }}>Tap items to bill. Add the customer&apos;s mobile and the visit and stamps are logged too.</p></div></div>
      <div className="pos">
        <div>
          <div className="app-card" style={{ marginBottom: 18 }}>
            <input className="pos-search" placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="chips">
              <button className={!cat ? "on" : ""} onClick={() => setCat(0)}>All</button>
              {categories.map((c) => <button key={c.id} className={cat === c.id ? "on" : ""} onClick={() => setCat(c.id)}>{c.name}</button>)}
            </div>
            {items.length === 0 ? (
              <p className="muted">Your menu is empty. <a href="/app/qr-menu" className="u">Add items</a> or bill a custom amount with ＋ Custom item.</p>
            ) : (
              <div className="tiles">
                {shown.map((i) => (
                  <button key={i.id} className={`tile${i.available ? "" : " off"}`} onClick={() => add(i)}>
                    <span className={`dot ${i.veg ? "veg" : "nv"}`} />
                    <b>{i.name}</b>
                    <span className="muted">{rs(i.price)}{i.stock != null && ` · ${i.stock} left`}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="app-card">
            <div className="app-top" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Bills</h2>
              <div style={{ display: "flex", gap: 8 }}>
                <input type="date" value={day} onChange={(e) => setDay(e.target.value)} style={{ width: "auto" }} />
                <button className="app-btn sm" onClick={exportCsv}>Export CSV</button>
              </div>
            </div>
            {bills && (
              <>
                <div className="mini-kpis">
                  <div><span>Bills</span><b>{bills.totals.count}</b></div>
                  <div><span>Sales</span><b>{rs(bills.totals.total)}</b></div>
                  <div><span>GST</span><b>{rs(bills.totals.gst)}</b></div>
                  <div><span>By mode</span><b style={{ fontSize: 14 }}>{Object.entries(bills.totals.byMode).map(([m, v]) => `${m.toUpperCase()} ${rs(v)}`).join(" / ") || "—"}</b></div>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table>
                    <thead><tr><th>#</th><th>Time</th><th>Customer</th><th>Mode</th><th>Total</th><th></th></tr></thead>
                    <tbody>{bills.bills.map((b) => (
                      <tr key={b.id} style={b.status === "cancelled" ? { opacity: 0.45, textDecoration: "line-through" } : undefined}>
                        <td>{b.bill_no}</td>
                        <td>{new Date(b.created_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</td>
                        <td>{b.customer_name || (b.phone ? `+${b.phone}` : b.table_name ? `Table ${b.table_name}` : "Walk-in")}</td>
                        <td>{b.payment_mode.toUpperCase()}</td><td>{rs(Number(b.total))}</td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <button className="app-btn sm" onClick={() => openReceipt(b.id)}>View</button>{" "}
                          {b.status === "paid" && Date.now() - new Date(b.created_at).getTime() < 24 * 3600e3 && <><button className="app-btn sm" onClick={() => reopen(b)} disabled={editing?.id === b.id}>＋ Add items</button>{" "}</>}
                          {b.status === "paid" && <button className="app-btn sm" onClick={() => cancel(b)} style={cancelId === b.id ? { borderColor: "#c0392b", color: "#ff9ea4" } : undefined}>{cancelId === b.id ? "Sure? Cancel bill" : "Cancel"}</button>}
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                  {bills.bills.length === 0 && <p className="muted">No bills on this day.</p>}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="app-card cart">
          <div className="app-top" style={{ marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>{editing ? `Bill #${editing.bill_no} · adding items` : `Current bill${orderId ? ` · order #${orderId}` : ""}`}</h2>
            {(cart.length > 0 || editing) && <button className="app-btn sm" onClick={clear}>{editing ? "Stop editing" : "Clear"}</button>}
          </div>
          {editing && <p className="muted" style={{ marginTop: 0 }}>Tap items on the left to add them to this bill. Totals and GST update, and &quot;Update bill&quot; saves it under the same bill number.</p>}
          {cart.length === 0 && <p className="muted">Tap items on the left to start a bill.</p>}
          {cart.map((l) => (
            <div key={l.key} className="cart-line">
              <span>{l.name}</span>
              <span className="qty"><button onClick={() => bump(l.key, -1)}>−</button>{l.qty}<button onClick={() => bump(l.key, 1)}>＋</button></span>
              <b>{rs(l.price * l.qty)}</b>
            </div>
          ))}
          {cust ? (
            <div className="pos-custom">
              <input placeholder="Item name" value={cust.name} autoFocus maxLength={120} onChange={(e) => setCust({ ...cust, name: e.target.value })} />
              <input placeholder="Price ₹" type="number" min={0} step="0.01" value={cust.price} onChange={(e) => setCust({ ...cust, price: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && addCustom()} />
              <select value={cust.gst} onChange={(e) => setCust({ ...cust, gst: e.target.value })} title="GST %">
                {["0", "5", "12", "18", "28"].map((g) => <option key={g} value={g}>GST {g}%</option>)}
              </select>
              <button className="app-btn sm pri" onClick={addCustom}>Add</button>
              <button className="app-btn sm" onClick={() => { setCust(null); setCustErr(""); }}>✕</button>
              {custErr && <div className="msg err" style={{ gridColumn: "1 / -1" }}>{custErr}</div>}
            </div>
          ) : <button className="app-btn sm" onClick={() => setCust({ name: "", price: "", gst: "5" })} style={{ margin: "8px 0 14px" }}>＋ Custom item</button>}
          <div className="form" style={{ gap: 10 }}>
            <div className="row">
              <label>Table<select value={form.table_name} onChange={set("table_name")}><option value="">Counter / takeaway</option>{tables.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label>Payment<select value={form.payment_mode} onChange={set("payment_mode")}><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="other">Other</option></select></label>
            </div>
            <div className="row">
              <label>Mobile (for loyalty)<input value={form.phone} onChange={set("phone")} inputMode="tel" placeholder="98xxxxxxxx" disabled={!!editing} /></label>
              <label>Name<input value={form.name} onChange={set("name")} disabled={!!editing} /></label>
            </div>
            <div className="row">
              <label>Coupon<input value={form.coupon} onChange={(e) => setForm((f) => ({ ...f, coupon: e.target.value.toUpperCase() }))} disabled={!!editing} /></label>
              <label>Extra discount ₹<input value={form.extra_discount} onChange={set("extra_discount")} type="number" min={0} /></label>
            </div>
            {editing && (editing.reward || editing.points > 0) && <p className="muted pos-loy">{editing.reward ? "Loyalty reward" : `${editing.points} points`} already used on this bill.</p>}
            {loyalty === "stamps" && !editing && <label className="check"><input type="checkbox" checked={form.redeem} onChange={set("redeem")} /> Redeem loyalty reward</label>}
            {loyalty === "points" && !editing && <label>Redeem points{loy?.balance ? ` (has ${loy.balance.points})` : ""}<input value={form.redeem_points} onChange={set("redeem_points")} type="number" min={0} placeholder="0" /></label>}
            {loyalty && loy?.balance && (
              <p className="muted pos-loy">
                {loy.customer || "Customer"}: {loyalty === "stamps" ? `${loy.balance.stamps} of ${loy.needed} stamps${loy.stampsEarned > 0 ? " · +1 stamp with this bill" : ""}${loy.balance.stamps >= loy.needed ? " · 🎁 reward ready" : ""}`
                  : `${loy.balance.points} points (₹${Math.floor(loy.balance.points * loy.pointValue)})${loy.pointsEarned ? ` · ${loy.pointsEarned > 0 ? "+" : ""}${loy.pointsEarned} with this ${editing ? "change" : "bill"}` : ""}`}
              </p>
            )}
            {loyalty && !editing && form.phone && loy && !loy.balance && <p className="muted pos-loy">New customer: {loyalty === "stamps" ? (loy.stampsEarned ? "first stamp with this bill" : "no stamp (bill under the minimum)") : `+${loy.pointsEarned} points with this bill`}.</p>}
          </div>
          <div className="totals">
            <div><span>Subtotal</span><span>{rs(totals.subtotal)}</span></div>
            <div><span>Discount</span><span>−{rs(totals.discount)}</span></div>
            <div><span>{inclusive ? "GST (included)" : "GST"}</span><span>{rs(totals.gst)}</span></div>
            <div className="grand"><span>Total</span><span>{rs(totals.total)}</span></div>
          </div>
          {err && <div className="msg err">{err}</div>}
          {msg && <div className="msg ok">{msg}</div>}
          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <button className="app-btn pri" style={{ flex: 1, justifyContent: "center" }} disabled={!cart.length || busy || !!err} onClick={save}>{busy ? "Saving…" : editing ? `Update bill #${editing.bill_no}` : "Save bill"}</button>
            <button className="app-btn" disabled={!cart.length || busy || !!orderId || !!editing} onClick={kitchen}>Send to kitchen</button>
          </div>
        </div>
      </div>
      {receipt && <Receipt data={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}
