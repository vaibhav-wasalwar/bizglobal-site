"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export type Order = {
  id: number; table_name: string; customer_name: string; phone: string; note: string; source: string; status: string; total: string; created_at: string;
  items: { item_id: number | null; name: string; price: string; qty: number }[];
};
const COLS = [
  { key: "new", title: "New", next: "preparing", btn: "Accept" },
  { key: "preparing", title: "Preparing", next: "ready", btn: "Ready" },
  { key: "ready", title: "Ready to serve", next: "served", btn: "Served" },
];
const OPEN = ["new", "preparing", "ready"];
const mins = (d: string) => Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
const dayIST = (d: string | Date) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const rs = (x: number) => `₹${Math.round(x).toLocaleString("en-IN")}`;
const where = (o: Order) => (!o.table_name ? "Counter" : /^(takeaway|delivery)/i.test(o.table_name) ? o.table_name : `Table ${o.table_name}`);

/** A short two-tone chime made in the browser (no sound file needed). */
function chime() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18); o.stop(ctx.currentTime + i * 0.18 + 0.4);
    });
  } catch { /* no audio */ }
}

export default function Board({ initial, codes }: { initial: Order[]; codes: boolean }) {
  const router = useRouter();
  const [orders, setOrders] = useState(initial);
  const [sound, setSound] = useState(true);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [, tick] = useState(0);
  const seen = useRef(new Set(initial.map((o) => o.id)));
  const soundRef = useRef(sound);

  useEffect(() => { const s = localStorage.getItem("bg_orders_sound"); if (s === "0") setSound(false); }, []);
  useEffect(() => { soundRef.current = sound; localStorage.setItem("bg_orders_sound", sound ? "1" : "0"); }, [sound]);

  const reload = useCallback(async () => {
    const r = await fetch("/api/biz/orders?all=1").then((r) => r.json()).catch(() => null);
    if (!r?.orders) return;
    const list = r.orders as Order[];
    if (list.some((o) => o.status === "new" && !seen.current.has(o.id)) && soundRef.current) chime();
    list.forEach((o) => seen.current.add(o.id));
    setOrders(list);
  }, []);
  // New QR orders show up within seconds.
  useEffect(() => { const t = setInterval(() => { reload(); tick((x) => x + 1); }, 8000); return () => clearInterval(t); }, [reload]);

  async function move(o: Order, status: string) {
    if (status === "cancelled" && confirmId !== o.id) { setConfirmId(o.id); setTimeout(() => setConfirmId((c) => (c === o.id ? null : c)), 4000); return; }
    setConfirmId(null);
    setOrders((l) => l.map((x) => (x.id === o.id ? { ...x, status } : x)));
    const r = await fetch(`/api/biz/orders/${o.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }).then((x) => x.json()).catch(() => ({ error: "Could not save. Check the internet and try again." }));
    setErr(r.error || "");
    reload(); router.refresh();
  }
  function bill(o: Order) {
    sessionStorage.setItem("bg_bill_order", JSON.stringify(o));
    router.push("/app/pos");
  }

  const today = dayIST(new Date());
  const todays = orders.filter((o) => dayIST(o.created_at) === today && o.status !== "cancelled");
  const qrSales = todays.filter((o) => o.source === "qr").reduce((s, o) => s + Number(o.total), 0);
  const allSales = todays.reduce((s, o) => s + Number(o.total), 0);
  const open = orders.filter((o) => OPEN.includes(o.status));
  const done = orders.filter((o) => !OPEN.includes(o.status) && Date.now() - new Date(o.created_at).getTime() < 18 * 3600e3);

  return (
    <>
      <div className="app-top ord-top">
        <div>
          <h1>Orders</h1>
          <p className="muted" style={{ margin: 0, maxWidth: 720 }}>Orders from table QR codes and POS KOTs appear here within seconds, with a sound. Keep this screen open in the kitchen or at the counter.</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <label className="check ord-sound"><input type="checkbox" checked={sound} onChange={(e) => { setSound(e.target.checked); if (e.target.checked) chime(); }} /> Sound</label>
          <Link href="/app/qr-menu" className="app-btn">Edit menu</Link>
        </div>
      </div>

      {err && <div className="msg err" role="alert" style={{ marginBottom: 16 }}>{err}</div>}
      <div className="ord-stats">
        <div className="app-card"><span>Orders today</span><b>{todays.length}</b></div>
        <div className="app-card"><span>Sales today</span><b>{rs(qrSales)}</b><small>from QR orders</small></div>
        <div className="app-card"><span>Average order</span><b>{rs(todays.length ? allSales / todays.length : 0)}</b></div>
        <div className="app-card"><span>Open now</span><b>{open.length}</b><small>not served yet</small></div>
      </div>

      <div className="ord-cols">
        {COLS.map((c) => {
          const list = open.filter((o) => o.status === c.key);
          return (
            <div key={c.key}>
              <h3 className="ord-h">{c.title} <span className={`ord-count ${c.key}`}>{list.length}</span></h3>
              {list.length === 0 && <p className="muted ord-none">None</p>}
              {list.map((o) => (
                <div key={o.id} className={`app-card ord-card ${c.key}${mins(o.created_at) >= 20 && c.key !== "ready" ? " late" : ""}`}>
                  <div className="oc-top">
                    <b>{where(o)}</b>
                    <span className="muted">#{o.id} · {mins(o.created_at)} min{o.source === "qr" ? " · QR" : ""}</span>
                  </div>
                  {(o.customer_name || o.phone) && <div className="muted oc-who">{[o.customer_name, o.phone && `+${o.phone}`].filter(Boolean).join(" · ")}</div>}
                  {!codes && o.source === "qr" && c.key === "new" && <div className="note">⚠ Number not checked. Confirm with the {o.table_name ? "table" : "guest"} before you accept.</div>}
                  <ul>{o.items.map((i, n) => <li key={n}><b>{i.qty} ×</b> {i.name}</li>)}</ul>
                  {o.note && <div className="note">📝 {o.note}</div>}
                  <div className="oc-foot">
                    <b>₹{Number(o.total).toLocaleString("en-IN")}</b>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className="app-btn sm pri" onClick={() => move(o, c.next)}>{c.btn}</button>
                      <button className="app-btn sm" onClick={() => bill(o)}>Bill</button>
                      {c.key === "new" && <button className="app-btn sm" onClick={() => move(o, "cancelled")} title="Cancel order" style={confirmId === o.id ? { borderColor: "#c0392b", color: "var(--a-erf)" } : undefined}>{confirmId === o.id ? "Sure?" : "✕"}</button>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      <div className="app-card ord-done">
        <h2>Completed (last 18 hours)</h2>
        {done.length === 0 && <p className="muted" style={{ margin: 0 }}>Nothing yet.</p>}
        {done.map((o) => (
          <div key={o.id} className="od-row">
            <b>#{o.id} · {where(o)}</b>
            <span className="muted od-items">{o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</span>
            <span className="od-right">
              {o.status === "served" && <button className="app-btn sm" onClick={() => bill(o)}>Bill</button>}
              <span className={`od-pill ${o.status}`}>{o.status}</span>
              <b>₹{Number(o.total).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
