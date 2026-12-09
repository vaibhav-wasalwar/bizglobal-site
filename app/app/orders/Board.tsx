"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export type Order = {
  id: number; table_name: string; customer_name: string; phone: string; note: string; source: string; status: string; total: string; created_at: string;
  items: { item_id: number | null; name: string; price: string; qty: number }[];
};
const COLS = [
  { key: "new", title: "New", next: "preparing", btn: "Accept" },
  { key: "preparing", title: "Preparing", next: "ready", btn: "Ready" },
  { key: "ready", title: "Ready", next: "served", btn: "Served" },
  { key: "served", title: "Served", next: "", btn: "" },
];
const mins = (d: string) => Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));

export default function Board({ initial }: { initial: Order[] }) {
  const router = useRouter();
  const [orders, setOrders] = useState(initial);
  const [, tick] = useState(0);
  async function reload() {
    const r = await fetch("/api/biz/orders").then((r) => r.json()).catch(() => null);
    if (r?.orders) setOrders(r.orders);
    router.refresh();
  }
  // Refresh every 20 seconds so new QR orders show up without reloading.
  useEffect(() => { const t = setInterval(() => { reload(); tick((x) => x + 1); }, 20000); return () => clearInterval(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function move(o: Order, status: string) {
    if (status === "cancelled" && !confirm(`Cancel order #${o.id}?`)) return;
    await fetch(`/api/biz/orders/${o.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    reload();
  }
  function bill(o: Order) {
    sessionStorage.setItem("bg_bill_order", JSON.stringify(o));
    router.push("/app/pos");
  }
  return (
    <>
      <div className="app-top">
        <div><h1>Orders</h1><p className="muted" style={{ margin: 0 }}>Orders from your QR menu and the POS &quot;Send to kitchen&quot; button. Updates every 20 seconds.</p></div>
        <button className="app-btn sm" onClick={reload}>Refresh</button>
      </div>
      <div className="kanban">
        {COLS.map((c) => {
          const list = orders.filter((o) => o.status === c.key);
          return (
            <div key={c.key} className="kcol">
              <h2>{c.title} <span className="badge">{list.length}</span></h2>
              {list.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Nothing here.</p>}
              {list.map((o) => (
                <div key={o.id} className="app-card kcard">
                  <div className="me-top" style={{ display: "flex", justifyContent: "space-between" }}>
                    <b>{o.table_name ? `Table ${o.table_name}` : "Takeaway"}</b>
                    <span className="muted" style={{ fontSize: 13 }}>#{o.id} · {mins(o.created_at)} min{o.source === "qr" ? " · QR" : ""}</span>
                  </div>
                  {(o.customer_name || o.phone) && <div className="muted" style={{ fontSize: 13.5 }}>{[o.customer_name, o.phone && `+${o.phone}`].filter(Boolean).join(" · ")}</div>}
                  <ul>{o.items.map((i, n) => <li key={n}>{i.qty} × {i.name}</li>)}</ul>
                  {o.note && <div className="note">📝 {o.note}</div>}
                  <div style={{ fontWeight: 700 }}>₹{Number(o.total).toLocaleString("en-IN")}</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {c.next && <button className="app-btn sm pri" onClick={() => move(o, c.next)}>{c.btn}</button>}
                    <button className="app-btn sm" onClick={() => bill(o)}>Bill</button>
                    {c.key === "new" && <button className="app-btn sm" onClick={() => move(o, "cancelled")} title="Cancel order">✕</button>}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}
