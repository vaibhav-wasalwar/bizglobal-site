"use client";
import { useEffect, useState } from "react";

type Item = { id: number; category_id: number | null; name: string; description: string; price: number; veg: boolean; egg: boolean; image: string; bestseller: boolean; available: boolean };
const STATUS: Record<string, string> = { new: "Sent to the kitchen", preparing: "Being prepared", ready: "Ready!", served: "Served. Enjoy!", billed: "Done. Thank you!", cancelled: "Cancelled. Please ask the staff." };

export default function GuestMenu({ slug, table, business, categories, items }: {
  slug: string; table: string; business: { name: string; city: string; ordering: boolean; prices: boolean; footer: string }; categories: { id: number; name: string }[]; items: Item[];
}) {
  const [qty, setQty] = useState<Record<number, number>>({});
  const [sheet, setSheet] = useState(false);
  const [f, setF] = useState({ table, name: "", phone: "", note: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [order, setOrder] = useState<{ id: number; total: number; status: string } | null>(null);

  const count = Object.values(qty).reduce((s, x) => s + x, 0);
  const total = items.reduce((s, i) => s + (qty[i.id] || 0) * i.price, 0);
  const bump = (id: number, d: number) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(50, (q[id] || 0) + d)) }));

  useEffect(() => {
    if (!order || ["served", "cancelled", "billed"].includes(order.status)) return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/public/order/${slug}/${order.id}`).then((r) => r.json()).catch(() => null);
      if (r?.status) setOrder((o) => (o ? { ...o, status: r.status } : o));
    }, 10000);
    return () => clearInterval(t);
  }, [order, slug]);

  async function place() {
    setBusy(true); setErr("");
    const res = await fetch(`/api/public/menu/${slug}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, items: Object.entries(qty).filter(([, q]) => q > 0).map(([id, q]) => ({ id: Number(id), qty: q })) }),
    });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setErr(r.error || "Could not place your order."); return; }
    setOrder({ id: r.order_id, total: r.total, status: "new" });
    setQty({}); setSheet(false);
  }

  const groups = [...categories.map((c) => ({ ...c, items: items.filter((i) => i.category_id === c.id) })), { id: 0, name: categories.length ? "More" : "Menu", items: items.filter((i) => !i.category_id || !categories.some((c) => c.id === i.category_id)) }].filter((g) => g.items.length);

  if (order) return (
    <div className="gm"><div className="gm-head"><h1>{business.name}</h1></div>
      <div className="gm-card" style={{ textAlign: "center" }}>
        <p className="gm-muted">Order #{order.id}{f.table ? ` · Table ${f.table}` : ""}</p>
        <h2 style={{ fontSize: "1.6rem", margin: "6px 0" }}>{STATUS[order.status] || order.status}</h2>
        <p>Total ₹{order.total.toLocaleString("en-IN")}. Please pay at the counter.</p>
        <button className="gm-btn" onClick={() => setOrder(null)}>Order something else</button>
      </div>
    </div>
  );

  return (
    <div className="gm">
      <div className="gm-head"><h1>{business.name}</h1>{(business.city || table) && <p className="gm-muted">{[business.city, table && `Table ${table}`].filter(Boolean).join(" · ")}</p>}</div>
      {items.length === 0 && <div className="gm-card">The menu is being set up. Please ask the staff.</div>}
      {groups.map((g) => (
        <section key={g.id}>
          <h2>{g.name}</h2>
          {g.items.map((i) => (
            <div key={i.id} className={`gm-item${i.available ? "" : " off"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i.image && <img className="gm-img" src={i.image} alt="" loading="lazy" />}
              <div style={{ flex: 1 }}>
                <span className={`ftype ${i.veg ? "veg" : i.egg ? "egg" : "nv"}`} /> <b>{i.name}</b>
                {i.bestseller && <span className="gm-tag">Bestseller</span>}
                {i.description && <div className="gm-muted" style={{ fontSize: 14 }}>{i.description}</div>}
                {business.prices && <div>₹{i.price.toLocaleString("en-IN")}</div>}
              </div>
              {!i.available ? <span className="gm-muted">Not available</span> : !business.ordering ? null : qty[i.id] ? (
                <span className="gm-qty"><button onClick={() => bump(i.id, -1)}>−</button>{qty[i.id]}<button onClick={() => bump(i.id, 1)}>＋</button></span>
              ) : <button className="gm-add" onClick={() => bump(i.id, 1)}>Add</button>}
            </div>
          ))}
        </section>
      ))}
      {business.footer && <p className="gm-muted gm-foot">{business.footer}</p>}
      {business.ordering && count > 0 && !sheet && <button className="gm-bar" onClick={() => setSheet(true)}>View order · {count} item{count > 1 ? "s" : ""} · ₹{total.toLocaleString("en-IN")}</button>}
      {business.ordering && sheet && (
        <div className="gm-sheet">
          <h2>Your order</h2>
          {items.filter((i) => qty[i.id]).map((i) => <div key={i.id} className="gm-line"><span>{qty[i.id]} × {i.name}</span><span>₹{(qty[i.id] * i.price).toLocaleString("en-IN")}</span></div>)}
          <div className="gm-line"><b>Total</b><b>₹{total.toLocaleString("en-IN")}</b></div>
          <input placeholder="Table number (if dining in)" value={f.table} onChange={(e) => setF({ ...f, table: e.target.value })} maxLength={30} />
          <input placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} />
          <input placeholder="Mobile (for loyalty points)" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={15} />
          <textarea placeholder="Anything we should know?" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={300} rows={2} />
          <input tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999 }} value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
          {err && <p style={{ color: "#c0392b" }}>{err}</p>}
          <div style={{ display: "flex", gap: 10 }}>
            <button className="gm-btn ghost" onClick={() => setSheet(false)}>Back</button>
            <button className="gm-btn" disabled={busy} onClick={place}>{busy ? "Placing…" : "Place order"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
