"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_STAFF_OFF } from "@/lib/access";
import Receipt, { type ReceiptData } from "./Receipt";

type Item = { id: number; category_id: number | null; name: string; price: number; gst_rate: number; veg: boolean; available: boolean; stock: number | null };
type Line = { key: string; id?: number; name: string; price: number; qty: number; gst_rate?: number; note?: string };
type Totals = { subtotal: number; discount: number; taxable: number; gst: number; total: number };
type Bill = { id: number; bill_no: number; customer_name: string; phone: string; table_name: string; total: string; payment_mode: string; status: string; created_at: string };
type BillList = { bills: Bill[]; totals: { count: number; total: number; gst: number; byMode: Record<string, number> } };
export type OpenOrder = {
  id: number; table_name: string; customer_name: string; phone: string; note: string; source: string; status: string; total: string; created_at: string; bill_group?: string | null;
  items: { item_id: number | null; name: string; price: string | number; qty: number }[];
};
type Kind = "table" | "takeaway" | "delivery";
type Ticket = { label: string; kind: Kind };
type Editing = { id: number; bill_no: number; coupon: string; reward: boolean; points: number };
type Group = { key: string; orders: OpenOrder[]; name: string; phone: string; total: number };
type Kot = { label: string; time: string; lines: Line[]; no: number };
type Loy = { on: boolean; mode: string; needed: number; pointValue: number; customer: string | null; balance: { stamps: number; points: number } | null; stampsEarned: number; pointsEarned: number; pointsRedeemed: number; redeemed: boolean };

const rs = (x: number) => `₹${(Math.round(x * 100) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const rs0 = (x: number) => `₹${Math.round(x).toLocaleString("en-IN")}`;
const EMPTY: Totals = { subtotal: 0, discount: 0, taxable: 0, gst: 0, total: 0 };
const BLANK_FORM = { payment_mode: "cash", phone: "", name: "", coupon: "", extra_discount: "", redeem: false, redeem_points: "" };
const mins = (d: string) => Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
const kindOf = (label: string, tables: string[]): Kind => (tables.includes(label) ? "table" : /^delivery/i.test(label) ? "delivery" : "takeaway");
const shownLabel = (label: string, tables: string[]) => (!label ? "Counter" : tables.includes(label) ? `Table ${label.replace(/^table\s*/i, "")}` : label);
const linesOf = (orders: OpenOrder[]) => {
  const m = new Map<string, Line>();
  for (const o of orders) for (const i of o.items) {
    const k = `${i.item_id ?? i.name}|${Number(i.price)}`;
    const ex = m.get(k);
    if (ex) ex.qty += Number(i.qty);
    else m.set(k, { key: `s${k}`, id: i.item_id ?? undefined, name: i.name, price: Number(i.price), qty: Number(i.qty), gst_rate: 0 });
  }
  return [...m.values()];
};
const whoOf = (b: Bill) => b.customer_name || (b.phone ? `+${b.phone}` : b.table_name ? (/^(takeaway|delivery)/i.test(b.table_name) ? b.table_name : `Table ${b.table_name}`) : "Walk-in");

async function api<T>(url: string, body?: unknown): Promise<T & { error?: string }> {
  const res = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return res.json().catch(() => ({ error: "Something went wrong." }));
}

export default function Pos({ free, codes, bizName, today, inclusive, loyalty, categories, items, tables, initialOrders }: {
  /* any discount and custom items allowed */ free: boolean; /* guests prove their number with a code */ codes: boolean;
  bizName: string; today: string; inclusive: boolean; loyalty: "" | "stamps" | "points"; categories: { id: number; name: string }[];
  items: Item[]; tables: string[]; initialOrders: OpenOrder[];
}) {
  const router = useRouter();
  const [view, setView] = useState<"tables" | "order" | "bills">("tables");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [orders, setOrders] = useState<OpenOrder[]>(initialOrders);
  const [drafts, setDrafts] = useState<Record<string, Line[]>>({});
  const [editing, setEditing] = useState<Editing | null>(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(0);
  const [form, setForm] = useState(BLANK_FORM);
  const [totals, setTotals] = useState<Totals>(EMPTY);
  const [loy, setLoy] = useState<Loy | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  // Which sent orders (and the new items) go on the bill being made. null = everything on the table.
  const [pick, setPick] = useState<{ ids: number[]; cart: boolean } | null>(null);
  const [saveErr, setSaveErr] = useState("");
  const [dlg, setDlg] = useState<"" | "free" | "number">("");
  const [dlgErr, setDlgErr] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [cancelOrderId, setCancelOrderId] = useState<number | null>(null);
  const [day, setDay] = useState(today);
  const [bills, setBills] = useState<BillList | null>(null);
  const [todayStats, setTodayStats] = useState<BillList | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [kot, setKot] = useState<Kot | null>(null);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [cust, setCust] = useState<{ name: string; price: string; gst: string } | null>(null);
  const [custErr, setCustErr] = useState("");
  const [, tick] = useState(0);
  const search = useRef<HTMLInputElement>(null);

  const draftKey = editing ? `bill:${editing.id}` : ticket?.label ?? "";
  const cart = useMemo(() => drafts[draftKey] || [], [drafts, draftKey]);
  const setCart = (fn: (c: Line[]) => Line[]) => setDrafts((d) => ({ ...d, [draftKey]: fn(d[draftKey] || []) }));

  // Orders already sent to the kitchen (KOT) for the open ticket.
  const sent = useMemo(() => (ticket && !editing ? orders.filter((o) => o.table_name === ticket.label) : []), [orders, ticket, editing]);
  // One group per bill: guests pick "one bill" or "separate" when they order again. Staff orders form their own group.
  const groups = useMemo(() => {
    const m = new Map<string, Group>();
    for (const o of [...sent].sort((a, b) => Number(a.id) - Number(b.id))) {
      const k = o.bill_group || "";
      const g = m.get(k) || { key: k, orders: [], name: "", phone: "", total: 0 };
      g.orders.push(o);
      g.name ||= o.customer_name; g.phone ||= o.phone; g.total += Number(o.total);
      m.set(k, g);
    }
    return [...m.values()];
  }, [sent]);
  const picked = useMemo(() => (pick ? sent.filter((o) => pick.ids.includes(Number(o.id))) : sent), [sent, pick]);
  const billCart = useMemo(() => (pick && !pick.cart && !editing ? [] : cart), [pick, cart, editing]);

  const refreshOrders = useCallback(async () => {
    const r = await api<{ orders: OpenOrder[] }>("/api/biz/orders");
    if (r.orders) setOrders(r.orders);
  }, []);
  const loadToday = useCallback(async () => { const r = await api<BillList>(`/api/biz/bills?from=${today}&to=${today}`); if (r.bills) setTodayStats(r); }, [today]);
  const loadBills = useCallback(async () => { const r = await api<BillList>(`/api/biz/bills?from=${day}&to=${day}`); if (r.bills) setBills(r); else setErr(r.error || "Could not load bills."); }, [day]);
  useEffect(() => { loadToday(); }, [loadToday]);
  useEffect(() => { if (view === "bills") loadBills(); }, [loadBills, view]);
  // New QR orders and kitchen changes show up without reloading; the clock keeps "running for" fresh.
  useEffect(() => { const t = setInterval(() => { refreshOrders(); tick((x) => x + 1); }, 20000); return () => clearInterval(t); }, [refreshOrders]);

  // An order sent from the kitchen board to be billed opens its table.
  useEffect(() => {
    const raw = sessionStorage.getItem("bg_bill_order");
    if (!raw) return;
    sessionStorage.removeItem("bg_bill_order");
    try {
      const o = JSON.parse(raw);
      setTicket({ label: o.table_name || "", kind: kindOf(o.table_name || "", tables) });
      setForm({ ...BLANK_FORM, phone: o.phone || "", name: o.customer_name || "" });
      setView("order");
    } catch { /* ignore */ }
  }, [tables]);

  // "/" jumps to the item search.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "/" && view === "order" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") { e.preventDefault(); search.current?.focus(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [view]);

  const billLines = useMemo(() => [...linesOf(picked), ...billCart], [picked, billCart]);
  const payload = useMemo(() => ({
    items: billLines.map((l) => (l.id ? { id: l.id, qty: l.qty, price: l.price } : { name: l.name, price: l.price, qty: l.qty, gst_rate: l.gst_rate ?? 0 })),
    ...form, table_name: ticket?.label ?? "", extra_discount: Number(form.extra_discount) || 0, redeem_points: Number(form.redeem_points) || 0,
    order_ids: picked.map((o) => Number(o.id)),
  }), [billLines, form, ticket, picked]);

  useEffect(() => {
    if (!billLines.length) { setTotals(EMPTY); setErr(""); setLoy(null); return; }
    const t = setTimeout(async () => {
      const r = await api<{ totals: Totals; loyalty: Loy }>(editing ? `/api/biz/bills/${editing.id}` : "/api/biz/bills", { ...payload, preview: true });
      if (r.error) setErr(r.error); else { setErr(""); setTotals(r.totals); setLoy(r.loyalty); }
    }, 250);
    return () => clearTimeout(t);
  }, [payload, billLines.length, editing]);

  function open(t: Ticket) {
    setEditing(null); setTicket(t); setPick(null); setSaveErr(""); setMsg(""); setErr(""); setQ(""); setCat(0); setCust(null);
    const o = orders.find((x) => x.table_name === t.label);
    setForm({ ...BLANK_FORM, phone: o?.phone || "", name: o?.customer_name || "" });
    setView("order");
  }
  function newTicket(kind: "takeaway" | "delivery") {
    const word = kind === "takeaway" ? "Takeaway" : "Delivery";
    const used = new Set(orders.map((o) => o.table_name).concat(Object.keys(drafts).filter((k) => drafts[k].length)));
    let n = 1;
    while (used.has(`${word} ${n}`)) n++;
    open({ label: `${word} ${n}`, kind });
  }
  function backToTables() { setEditing(null); setTicket(null); setBillOpen(false); setPick(null); setSaveErr(""); setDlg(""); setView("tables"); setErr(""); refreshOrders(); }

  const shown = items.filter((i) => (!cat || i.category_id === cat) && i.name.toLowerCase().includes(q.toLowerCase()));
  const add = (i: Item) => {
    if (!i.available) return;
    setCart((c) => {
      const ex = c.find((l) => l.id === i.id && !l.note);
      return ex ? c.map((l) => (l === ex ? { ...l, qty: l.qty + 1 } : l)) : [...c, { key: `i${i.id}-${Date.now()}`, id: i.id, name: i.name, price: i.price, qty: 1 }];
    });
  };
  const bump = (key: string, d: number) => setCart((c) => c.map((l) => (l.key === key ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0));
  const setNote = (key: string, note: string) => setCart((c) => c.map((l) => (l.key === key ? { ...l, note: note.slice(0, 80) } : l)));
  const addCustom = () => {
    if (!cust) return;
    const name = cust.name.trim().slice(0, 120), price = Number(cust.price), gst = Number(cust.gst || 0);
    if (!name) return setCustErr("Enter the item name.");
    if (cust.price === "" || !(price >= 0)) return setCustErr("Enter a valid price.");
    setCart((c) => [...c, { key: `c${Date.now()}`, name, price, qty: 1, gst_rate: gst }]);
    setCust(null); setCustErr("");
  };

  async function sendKot() {
    if (!ticket || !cart.length) return;
    setBusy(true); setErr("");
    const notes = cart.filter((l) => l.note).map((l) => `${l.name}: ${l.note}`).join("; ");
    const r = await api<{ order_id: number }>("/api/biz/orders", {
      items: cart.map((l) => (l.id ? { id: l.id, qty: l.qty } : { name: l.name, price: l.price, qty: l.qty })),
      table_name: ticket.label, name: form.name, phone: form.phone, note: notes,
    });
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    setKot({ label: shownLabel(ticket.label, tables), time: new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }), lines: cart, no: r.order_id });
    setDrafts((d) => ({ ...d, [draftKey]: [] }));
    refreshOrders();
  }

  /** Opens the bill window for one group, or for everything on the table. */
  function openBill(g?: Group) {
    setSaveErr("");
    setPick({ ids: (g ? g.orders : sent).map((o) => Number(o.id)), cart: !g || groups.length === 1 });
    if (g) setForm((f) => (f.phone === g.phone ? { ...f, name: f.name || g.name } : { ...BLANK_FORM, payment_mode: f.payment_mode, phone: g.phone, name: g.name }));
    setBillOpen(true);
  }
  function closeBill() { setBillOpen(false); setPick(null); setSaveErr(""); }
  const togglePick = (id: number) => setPick((p) => p && { ...p, ids: p.ids.includes(id) ? p.ids.filter((x) => x !== id) : [...p.ids, id] });

  function openDlg(d: "free" | "number") { setDlgErr(""); setNewPhone(""); setCancelOrderId(null); setDlg(d); refreshOrders(); }
  async function tableAction(body: { action: "free" } | { action: "number"; phone: string }) {
    if (!ticket) return;
    setBusy(true); setDlgErr("");
    const r = await api<{ phone?: string }>("/api/biz/tables", { table: ticket.label, ...body });
    setBusy(false);
    if (r.error) { setDlgErr(r.error); refreshOrders(); return; }
    const name = shownLabel(ticket.label, tables);
    if (body.action === "free") { backToTables(); setMsg(`${name} is free. Anyone can order on it now.`); }
    else { setDlg(""); setMsg(`+${r.phone} can now order on ${name}.`); }
  }
  async function cancelOrder(id: number) {
    if (cancelOrderId !== id) { setCancelOrderId(id); return; }
    setCancelOrderId(null); setDlgErr("");
    const r = await api(`/api/biz/orders/${id}`, { status: "cancelled" });
    if (r.error) setDlgErr(r.error);
    refreshOrders();
  }

  async function saveBill(mode?: string) {
    if (!billLines.length) return;
    setBusy(true); setMsg(""); setSaveErr("");
    const body = mode ? { ...payload, payment_mode: mode } : payload;
    const r = await api<{ id: number; bill_no: number; reward: string }>(editing ? `/api/biz/bills/${editing.id}` : "/api/biz/bills", body);
    setBusy(false);
    if (r.error) { setSaveErr(r.error); refreshOrders(); return; }
    const keepCart = !!pick && !pick.cart && !editing;
    setMsg(`Bill #${r.bill_no} ${editing ? "updated" : "saved"}.${r.reward ? ` ${r.reward}.` : ""}`);
    if (!keepCart) setDrafts((d) => ({ ...d, [draftKey]: [] }));
    setForm(BLANK_FORM);
    backToTables();
    loadToday();
    if (view === "bills") loadBills();
    router.refresh();
    openReceipt(r.id);
  }

  async function openReceipt(id: number) { setReceipt(await api<ReceiptData>(`/api/biz/bills/${id}`)); }
  async function reopen(b: Bill) {
    setMsg(""); setErr(""); setPick(null); setSaveErr("");
    const r = await api<{ bill: { id: number; bill_no: number; customer_name: string; phone: string; table_name: string; payment_mode: string; coupon_code: string; extra_discount: number; reward_redeemed: boolean; points_redeemed: number };
      items: { item_id: number | null; name: string; price: number; qty: number; gst_rate: number }[] }>(`/api/biz/bills/${b.id}?edit=1`);
    if (r.error) { setErr(r.error); setMsg(""); return; }
    const x = r.bill;
    setTicket({ label: x.table_name, kind: kindOf(x.table_name, tables) });
    setEditing({ id: x.id, bill_no: x.bill_no, coupon: x.coupon_code, reward: x.reward_redeemed, points: x.points_redeemed });
    setDrafts((d) => ({ ...d, [`bill:${x.id}`]: r.items.map((i, k) => (i.item_id ? { key: `b${k}`, id: i.item_id, name: i.name, price: i.price, qty: i.qty }
      : { key: `b${k}`, name: i.name, price: i.price, qty: i.qty, gst_rate: i.gst_rate })) }));
    setForm({ ...BLANK_FORM, payment_mode: x.payment_mode, phone: x.phone, name: x.customer_name, coupon: x.coupon_code, extra_discount: x.extra_discount ? String(x.extra_discount) : "" });
    setQ(""); setCat(0);
    setView("order");
  }
  async function cancel(b: Bill) {
    if (cancelId !== b.id) { setCancelId(b.id); setTimeout(() => setCancelId((c) => (c === b.id ? null : c)), 4000); return; }
    setCancelId(null);
    const r = await api(`/api/biz/bills/${b.id}/cancel`, {});
    if (r.error) { setMsg(""); setErr(r.error); } else { setErr(""); setMsg(`Bill #${b.bill_no} cancelled. Stamps, points, coupon use and stock were put back.`); }
    loadBills(); loadToday();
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
  const lastBill = todayStats?.bills.find((b) => b.status === "paid");
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  // Tables plus any running takeaway / delivery / counter tickets.
  const byLabel = useMemo(() => {
    const m = new Map<string, OpenOrder[]>();
    for (const o of orders) m.set(o.table_name, [...(m.get(o.table_name) || []), o]);
    return m;
  }, [orders]);
  const extraTickets = [...new Set([...byLabel.keys(), ...Object.keys(drafts).filter((k) => !k.startsWith("bill:") && drafts[k].length)])].filter((l) => !tables.includes(l));
  const card = (label: string) => {
    const os = byLabel.get(label) || [];
    const draft = (drafts[label] || []).length;
    const since = os.length ? os.reduce((a, o) => (o.created_at < a ? o.created_at : a), os[0].created_at) : "";
    const m = since ? mins(since) : 0;
    const total = os.reduce((s, o) => s + Number(o.total), 0);
    const st = os.length ? (m >= 90 ? "late" : "run") : draft ? "draft" : "free";
    return (
      <button key={label || "_counter"} className={`pt-card ${st}`} onClick={() => open({ label, kind: kindOf(label, tables) })}>
        <b>{shownLabel(label, tables)}</b>
        {os.some((o) => o.source === "qr") && <span className="pt-qr">QR</span>}
        <span>{os.length ? `${rs0(total)} · ${m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`}` : draft ? `${draft} item${draft > 1 ? "s" : ""} not sent` : "Free"}</span>
      </button>
    );
  };

  const newCount = cart.reduce((s, l) => s + l.qty, 0);
  // Shown straight away; the server total (discounts, GST on top) replaces it a moment later.
  const shownTotal = totals.total || billLines.reduce((s, l) => s + l.price * l.qty, 0);
  const t = todayStats?.totals;

  return (
    <div className="pos2">
      <header className="pos2-top">
        <Link href="/app" className="pos2-back" title="Back to dashboard">←</Link>
        <b className="pos2-biz">{bizName}</b>
        <nav>
          <button className={view === "tables" ? "on" : ""} onClick={backToTables}>Tables</button>
          <button className={view === "order" && ticket?.kind === "takeaway" && !editing ? "on" : ""} onClick={() => newTicket("takeaway")}>+ Takeaway</button>
          <button className={view === "order" && ticket?.kind === "delivery" && !editing ? "on" : ""} onClick={() => newTicket("delivery")}>+ Delivery</button>
          <button className={view === "bills" ? "on" : ""} onClick={() => { setDay(today); setView("bills"); setMsg(""); setErr(""); }}>Bills {t?.count ?? 0}</button>
        </nav>
        <div className="pos2-today">
          <span>Today <b>{rs0(t?.total ?? 0)}</b></span>
          <small>C {rs0(t?.byMode.cash ?? 0)} · U {rs0(t?.byMode.upi ?? 0)} · Card {rs0(t?.byMode.card ?? 0)}</small>
        </div>
        <button className="pos2-icon" title={lastBill ? `Print last bill #${lastBill.bill_no}` : "No bills yet today"} disabled={!lastBill} onClick={() => lastBill && openReceipt(lastBill.id)}>🖨</button>
        <Link className="pos2-icon" href="/app/qr-menu?tab=settings" title="Bill & GST settings">⚙</Link>
      </header>

      {view === "tables" && (
        <div className="pos2-tables">
          {msg && <div className="msg ok" style={{ marginBottom: 14 }}>{msg}</div>}
          {tables.length === 0 && extraTickets.length === 0 && <p className="muted">No tables yet. <Link href="/app/qr-menu?tab=tables" className="u">Add your tables</Link>, or start a + Takeaway.</p>}
          <div className="pt-grid">{tables.map(card)}{extraTickets.map(card)}</div>
          <p className="pt-legend"><i className="run" /> running · <i className="late" /> running over 90 min · QR = customer ordered from the table QR</p>
        </div>
      )}

      {view === "order" && ticket && (
        <div className="pos2-order">
          <aside className="pos2-cats">
            <button className={!cat ? "on" : ""} onClick={() => setCat(0)}>All</button>
            {categories.map((c) => <button key={c.id} className={cat === c.id ? "on" : ""} onClick={() => setCat(c.id)}>{c.name}</button>)}
          </aside>
          <section className="pos2-items">
            <div className="pos2-head">
              <button className="app-btn sm" onClick={backToTables}>← Tables</button>
              <b>{editing ? `Bill #${editing.bill_no}` : shownLabel(ticket.label, tables)}</b>
              {(editing || ticket.kind !== "table") && <span className="pos2-badge">{editing ? "Adding items" : ticket.kind === "delivery" ? "Delivery" : "Takeaway"}</span>}
              <input ref={search} placeholder="Search item  ( / )" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {items.length === 0 ? (
              <p className="muted">Your menu is empty. <Link href="/app/qr-menu" className="u">Add items</Link> or bill a custom item.</p>
            ) : (
              <div className="pos2-grid">
                {shown.map((i) => (
                  <button key={i.id} className={`pos2-tile${i.available ? "" : " off"}`} onClick={() => add(i)}>
                    <span className="nm"><i className={`vd ${i.veg ? "veg" : "nv"}`} />{i.name}</span>
                    <b>{rs0(i.price)}{i.stock != null && <small> · {i.stock} left</small>}</b>
                  </button>
                ))}
                {shown.length === 0 && <p className="muted">No items match.</p>}
              </div>
            )}
          </section>

          <section className="pos2-cart">
            <h2>{editing ? `Bill #${editing.bill_no} · adding items` : shownLabel(ticket.label, tables)}</h2>
            {ticket.kind === "table" && !editing && (
              <div className="pos2-tbl">
                <button className="app-btn sm" onClick={() => openDlg("number")}>Change number</button>
                <button className="app-btn sm" onClick={() => openDlg("free")}>Free table</button>
              </div>
            )}
            {msg && <div className="msg ok" style={{ marginBottom: 8 }}>{msg}</div>}
            <div className="pos2-lines">
              {groups.length > 0 && <h6>SENT TO KITCHEN{groups.length > 1 ? ` · ${groups.length} BILLS` : ""}</h6>}
              {groups.map((g, n) => (
                <div key={g.key} className="pg">
                  <div className="pg-top">
                    <div>
                      <b>{g.name || (g.key ? `Bill ${n + 1}` : "Staff orders")}</b>
                      <small>{[g.phone && `+${g.phone}`, `${g.orders.length} order${g.orders.length > 1 ? "s" : ""}`, rs0(g.total)].filter(Boolean).join(" · ")}</small>
                    </div>
                    <button className="app-btn sm pri" disabled={busy} onClick={() => openBill(g)}>Bill</button>
                  </div>
                  {!codes && g.orders.some((o) => o.source === "qr" && o.status === "new") && <p className="muted" style={{ margin: "4px 0" }}>⚠ QR order not accepted yet. Confirm with the table.</p>}
                  {linesOf(g.orders).map((l) => (
                    <div key={l.key} className="pl sent"><span>{l.name}</span><span className="q">× {l.qty}</span><b>{rs(l.price * l.qty)}</b></div>
                  ))}
                </div>
              ))}
              {cart.length > 0 && <h6>{editing ? "ITEMS ON THIS BILL" : "NEW"}</h6>}
              {cart.map((l) => (
                <div key={l.key} className="pl">
                  <div className="nmn">
                    <span>{l.name}</span>
                    {!editing && <input className="pnote" placeholder="+ note" value={l.note || ""} onChange={(e) => setNote(l.key, e.target.value)} />}
                  </div>
                  <span className="qty"><button onClick={() => bump(l.key, -1)}>−</button>{l.qty}<button onClick={() => bump(l.key, 1)}>+</button></span>
                  <b>{rs(l.price * l.qty)}</b>
                </div>
              ))}
              {!cart.length && !sent.length && <p className="muted pos2-empty">Tap items to add them.</p>}
              {cust ? (
                <div className="pos-custom">
                  <input placeholder="Item name" value={cust.name} autoFocus maxLength={120} onChange={(e) => setCust({ ...cust, name: e.target.value })} />
                  <input placeholder="Price ₹" type="number" min={0} step="0.01" value={cust.price} onChange={(e) => setCust({ ...cust, price: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addCustom()} />
                  <select value={cust.gst} onChange={(e) => setCust({ ...cust, gst: e.target.value })} title="GST %">
                    {["0", "5", "12", "18", "28"].map((g) => <option key={g} value={g}>GST {g}%</option>)}
                  </select>
                  <button className="app-btn sm pri" onClick={addCustom}>Add</button>
                  <button className="app-btn sm" onClick={() => { setCust(null); setCustErr(""); }}>✕</button>
                  {custErr && <div className="msg err" style={{ gridColumn: "1 / -1" }}>{custErr}</div>}
                </div>
              ) : free && <button className="pos2-link" onClick={() => setCust({ name: "", price: "", gst: "5" })}>＋ Custom item</button>}
            </div>
            <div className="pos2-foot">
              {totals.discount > 0 && <div className="pf-row"><span>Discount</span><span>−{rs(totals.discount)}</span></div>}
              {totals.gst > 0 && <div className="pf-row"><span>{inclusive ? "GST (included)" : "GST"}</span><span>{rs(totals.gst)}</span></div>}
              <div className="pf-total"><span>{groups.length > 1 ? "Table total" : "Total"}</span><span>{rs0(shownTotal)}</span></div>
              {(saveErr || err) && !billOpen && <div className="msg err">{saveErr || err}</div>}
              <div className="pf-btns">
                <button disabled={!cart.length || busy || !!editing} onClick={sendKot} title={editing ? "Not needed when adding to a saved bill" : "Send new items to the kitchen"}>🧾 KOT{newCount && !editing ? ` (${newCount})` : ""}</button>
                <button disabled={!billLines.length || busy} onClick={() => openBill()}>{groups.length > 1 ? "₹ Bill all together…" : "₹ Bill…"}</button>
              </div>
              {groups.length < 2 && <button className="pf-cash" disabled={!billLines.length || busy || !!err} onClick={() => saveBill(editing ? undefined : "cash")}>
                {busy ? "Saving…" : editing ? `✓ Update bill #${editing.bill_no} · ${rs0(shownTotal)}` : `✓ Cash ${rs0(shownTotal)}`}
              </button>}
            </div>
          </section>
        </div>
      )}

      {view === "bills" && (
        <div className="pos2-bills">
          <div className="app-card">
            <div className="app-top" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Bills</h2>
              <div style={{ display: "flex", gap: 8 }}>
                <input type="date" value={day} onChange={(e) => setDay(e.target.value)} style={{ width: "auto" }} />
                <button className="app-btn sm" onClick={exportCsv}>Export CSV</button>
              </div>
            </div>
            {err && <div className="msg err" style={{ marginBottom: 10 }}>{err}</div>}
            {msg && <div className="msg ok" style={{ marginBottom: 10 }}>{msg}</div>}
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
                        <td>{whoOf(b)}</td>
                        <td>{b.payment_mode.toUpperCase()}</td><td>{rs(Number(b.total))}</td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <button className="app-btn sm" onClick={() => openReceipt(b.id)}>View</button>{" "}
                          {b.status === "paid" && Date.now() - new Date(b.created_at).getTime() < 24 * 3600e3 && <><button className="app-btn sm" onClick={() => reopen(b)}>＋ Add items</button>{" "}</>}
                          {b.status === "paid" && <button className="app-btn sm" onClick={() => cancel(b)} style={cancelId === b.id ? { borderColor: "#c0392b", color: "var(--a-erf)" } : undefined}>{cancelId === b.id ? "Sure? Cancel bill" : "Cancel"}</button>}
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
      )}

      {billOpen && ticket && (
        <div className="modal-bg" onClick={closeBill}>
          <div className="modal pos2-billmodal" onClick={(e) => e.stopPropagation()}>
            <h2>{editing ? `Update bill #${editing.bill_no}` : `Bill · ${shownLabel(ticket.label, tables)}`}</h2>
            {!editing && pick && sent.length > 0 && (sent.length > 1 || cart.length > 0) && (
              <div className="pg-pick">
                <p className="muted">Orders on this bill. Tick to add, untick to leave for another bill.</p>
                {groups.flatMap((g) => g.orders).map((o) => (
                  <label key={o.id} className="check">
                    <input type="checkbox" checked={pick.ids.includes(Number(o.id))} onChange={() => togglePick(Number(o.id))} />
                    <span><b>#{o.id}</b> {o.customer_name || (o.source === "qr" ? "Guest" : "Staff")} · {o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</span>
                    <b>{rs0(Number(o.total))}</b>
                  </label>
                ))}
                {cart.length > 0 && (
                  <label className="check">
                    <input type="checkbox" checked={pick.cart} onChange={() => setPick((p) => p && { ...p, cart: !p.cart })} />
                    <span>New items, not sent yet · {cart.map((l) => `${l.qty}× ${l.name}`).join(", ")}</span>
                    <b>{rs0(cart.reduce((s, l) => s + l.price * l.qty, 0))}</b>
                  </label>
                )}
                {!billLines.length && <p className="muted">Tick at least one order to make a bill.</p>}
              </div>
            )}
            <div className="form" style={{ gap: 10 }}>
              <div className="row">
                <label>Mobile (for loyalty)<input value={form.phone} onChange={set("phone")} inputMode="tel" placeholder="98xxxxxxxx" disabled={!!editing} /></label>
                <label>Name<input value={form.name} onChange={set("name")} disabled={!!editing} /></label>
              </div>
              <div className="row">
                <label>Coupon<input value={form.coupon} onChange={(e) => setForm((f) => ({ ...f, coupon: e.target.value.toUpperCase() }))} disabled={!!editing} /></label>
                <label>Extra discount ₹{!free && ` (up to ${MAX_STAFF_OFF}%)`}<input value={form.extra_discount} onChange={set("extra_discount")} type="number" min={0} /></label>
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
            {(saveErr || err) && <div className="msg err" style={{ marginTop: 10 }}>{saveErr || err}</div>}
            <p className="muted" style={{ margin: "14px 0 8px" }}>Paid by</p>
            <div className="pos2-pay">
              {(["cash", "upi", "card", "other"] as const).map((m) => (
                <button key={m} className={`app-btn${form.payment_mode === m ? " pri" : ""}`} disabled={busy || !!err || !billLines.length}
                  onClick={() => { setForm((f) => ({ ...f, payment_mode: m })); saveBill(m); }}>
                  {m === "upi" ? "UPI" : m[0].toUpperCase() + m.slice(1)}
                </button>
              ))}
            </div>
            <button className="app-btn" style={{ marginTop: 12 }} onClick={closeBill}>Close</button>
          </div>
        </div>
      )}

      {dlg && ticket && (
        <div className="modal-bg" onClick={() => setDlg("")}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            {dlg === "free" ? (
              <>
                <h2>Free {shownLabel(ticket.label, tables)}</h2>
                {sent.length > 0 ? (
                  <div className="pg-pick">
                    <p className="muted">These orders are not paid. Bill or cancel them first, then free the table.</p>
                    {sent.map((o) => (
                      <div key={o.id} className="check">
                        <span><b>#{o.id}</b> {o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</span>
                        <b>{rs0(Number(o.total))}</b>
                        <button className="app-btn sm" onClick={() => cancelOrder(Number(o.id))}>{cancelOrderId === Number(o.id) ? "Sure? Cancel order" : "Cancel order"}</button>
                      </div>
                    ))}
                  </div>
                ) : <p className="muted">Nothing is unpaid here. Any number will be able to order on this table.</p>}
              </>
            ) : (
              <>
                <h2>Change number · {shownLabel(ticket.label, tables)}</h2>
                <p className="muted">Only this number will be able to order from the table QR until the table is paid. Orders already placed stay as they are.</p>
                <input value={newPhone} onChange={(e) => setNewPhone(e.target.value)} inputMode="tel" placeholder="New mobile number" maxLength={15} autoFocus />
              </>
            )}
            {dlgErr && <div className="msg err" style={{ marginTop: 10 }}>{dlgErr}</div>}
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              {dlg === "free" ? <button className="app-btn pri" disabled={busy || sent.length > 0} onClick={() => tableAction({ action: "free" })}>Free table</button>
                : <button className="app-btn pri" disabled={busy || !newPhone.trim()} onClick={() => tableAction({ action: "number", phone: newPhone })}>Save number</button>}
              <button className="app-btn" onClick={() => setDlg("")}>Close</button>
            </div>
          </div>
        </div>
      )}

      {kot && (
        <div className="modal-bg" onClick={() => setKot(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="receipt print-area">
              <div style={{ textAlign: "center" }}><b style={{ fontSize: 15 }}>KOT #{kot.no}</b><div>{kot.label} · {kot.time}</div></div>
              <hr />
              {kot.lines.map((l) => (
                <div key={l.key}><div className="rl"><span><b>{l.qty} ×</b> {l.name}</span></div>{l.note && <div style={{ paddingLeft: 18 }}>↳ {l.note}</div>}</div>
              ))}
              <hr />
            </div>
            <p className="muted" style={{ margin: "10px 0 0" }}>Sent to the kitchen. You can see it on the Orders board.</p>
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button className="app-btn pri" onClick={() => window.print()}>Print KOT</button>
              <button className="app-btn" onClick={() => setKot(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
      {receipt && <Receipt data={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}
