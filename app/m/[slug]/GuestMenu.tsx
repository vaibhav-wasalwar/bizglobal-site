"use client";
import { useEffect, useRef, useState } from "react";
import DishArt from "./DishArt";
import { JAIN, SPICE, type Jain } from "@/lib/dish-info";

type Item = { id: number; category_id: number | null; name: string; description: string; price: number; veg: boolean; egg: boolean; image: string; bestseller: boolean; available: boolean; spice: number; jain: Jain; ingredients: string };
type Business = { name: string; city: string; ordering: boolean; prices: boolean; footer: string; logo: string; plate: "light" | "dark" | "none" };
const STEPS = [["new", "Sent"], ["preparing", "Cooking"], ["ready", "Ready"], ["served", "Served"]] as const;
const STATUS: Record<string, string> = { new: "Sent. The staff will accept it", preparing: "Being prepared", ready: "Ready!", served: "Served. Enjoy!", billed: "Done. Thank you!", cancelled: "Cancelled. Please ask the staff." };

/** Tables are often already named "Table 1". */
const tableLabel = (t: string) => (/^table\b/i.test(t) ? t : `Table ${t}`);
const typeName = (i: Item) => (i.veg ? "Veg" : i.egg ? "Contains egg" : "Non-veg");

function Head({ business, table }: { business: Business; table?: string }) {
  return (
    <header className="gm-head">
      <div>
        <h1>{business.name}</h1>
        {(business.city || table) && <div className="gm-where">{table && <b>{tableLabel(table)}</b>}<span style={{ textTransform: "capitalize" }}>{business.city}</span></div>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {business.logo && <img className={`gm-logo ${business.plate}`} src={business.logo} alt={`${business.name} logo`} />}
    </header>
  );
}

/** Spice and Jain badges. Nothing is shown for dishes that aren't spicy or have no Jain information. */
function Badges({ i }: { i: Item }) {
  if (!i.spice && i.jain !== "yes" && i.jain !== "option") return null;
  return (
    <span className="gm-badges">
      {i.spice > 0 && <span className="gm-badge hot"><span aria-hidden="true">{"🌶".repeat(i.spice)}</span> {SPICE[i.spice]}</span>}
      {(i.jain === "yes" || i.jain === "option") && <span className="gm-badge jain">{JAIN[i.jain]}</span>}
    </span>
  );
}

export default function GuestMenu({ slug, otp, table, business, theme, categories, items }: {
  slug: string; otp: boolean; table: string; business: Business; theme: Record<string, string>; categories: { id: number; name: string }[]; items: Item[];
}) {
  const [qty, setQty] = useState<Record<number, number>>({});
  const [sheet, setSheet] = useState(false);
  const [dish, setDish] = useState<Item | null>(null); // dish whose details are open
  const [f, setF] = useState({ table, name: "", phone: "", note: "", website: "" });
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<Record<string, boolean>>({});
  const [active, setActive] = useState(0);
  const nav = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [step, setStep] = useState<"details" | "code">("details");
  const [code, setCode] = useState("");
  const [testCode, setTestCode] = useState("");
  const [running, setRunning] = useState<{ count?: number; total?: number } | null>(null); // set when the guest must pick one bill or a separate one
  const [order, setOrder] = useState<{ id: number; total: number; status: string; key: string } | null>(null);

  const count = Object.values(qty).reduce((s, x) => s + x, 0);
  const total = items.reduce((s, i) => s + (qty[i.id] || 0) * i.price, 0);
  const bump = (id: number, d: number) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(50, (q[id] || 0) + d)) }));

  useEffect(() => {
    if (!order || ["served", "cancelled", "billed"].includes(order.status)) return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/public/order/${slug}/${order.id}?k=${order.key}`).then((r) => r.json()).catch(() => null);
      if (r?.status) setOrder((o) => (o ? { ...o, status: r.status } : o));
    }, 10000);
    return () => clearInterval(t);
  }, [order, slug]);

  useEffect(() => {
    if (!dish && !sheet) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") { setDish(null); setSheet(false); } };
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", close);
    return () => { document.body.style.overflow = before; window.removeEventListener("keydown", close); };
  }, [dish, sheet]);

  const adder = (i: Item) => !i.available ? <span className="gm-out">Sold out</span> : !business.ordering ? null : qty[i.id] ? (
    <span className="gm-qty"><button aria-label={`Remove one ${i.name}`} onClick={() => bump(i.id, -1)}>−</button>{qty[i.id]}<button aria-label={`Add one more ${i.name}`} onClick={() => bump(i.id, 1)}>＋</button></span>
  ) : <button className="gm-add" onClick={() => bump(i.id, 1)}>Add</button>;

  useEffect(() => { if (sheet && count === 0) setSheet(false); }, [sheet, count]); // the last dish was removed in the order sheet

  const phoneDigits = f.phone.replace(/\D/g, "");
  function detailsProblem() {
    if (f.name.trim().length < 2) return "Please enter your name.";
    if (!/^(?:91|0)?[6-9]\d{9}$/.test(phoneDigits)) return "Please enter a valid 10-digit mobile number.";
    return "";
  }

  async function sendCode() {
    const p = detailsProblem();
    if (p) { setErr(p); return; }
    setBusy(true); setErr("");
    const res = await fetch(`/api/public/menu/${slug}/otp`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: f.phone, table: f.table }),
    });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setErr(r.error || "Could not send the code. Please try again."); return; }
    if (r.required === false) { place(); return; }
    setTestCode(r.devCode || ""); setCode(""); setRunning(null); setStep("code");
  }

  async function place(choice?: "join" | "separate") {
    const p = detailsProblem();
    if (p) { setErr(p); setStep("details"); return; }
    setBusy(true); setErr("");
    const res = await fetch(`/api/public/menu/${slug}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, code, bill_choice: choice, items: Object.entries(qty).filter(([, q]) => q > 0).map(([id, q]) => ({ id: Number(id), qty: q })) }),
    });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (r.need_choice) { setRunning(r.running || {}); return; }
    if (!res.ok) { setErr(r.error || "Could not place your order."); return; }
    setOrder({ id: r.order_id, total: r.total, status: "new", key: r.key || "" });
    setQty({}); setSheet(false); setStep("details"); setCode(""); setTestCode(""); setRunning(null);
  }

  const catName = (i: Item) => categories.find((c) => c.id === i.category_id)?.name ?? "";
  const filters = ([
    ["best", "Bestsellers", (i: Item) => i.bestseller],
    ["veg", "Veg only", (i: Item) => i.veg],
    ["jain", "Jain", (i: Item) => i.jain === "yes" || i.jain === "option"],
    ["spicy", "Spicy", (i: Item) => i.spice > 0],
    ["mild", "Not spicy", (i: Item) => i.spice === 0],
  ] as [string, string, (i: Item) => boolean][]).filter(([, , fits]) => items.some(fits) && !items.every(fits)); // a filter that changes nothing isn't shown
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((i) => filters.every(([k, , fits]) => !only[k] || fits(i))
    && words.every((w) => `${i.name} ${i.description} ${i.ingredients} ${catName(i)}`.toLowerCase().includes(w)));
  const groups = [...categories.map((c) => ({ ...c, items: shown.filter((i) => i.category_id === c.id) })), { id: 0, name: categories.length ? "More" : "Menu", items: shown.filter((i) => !i.category_id || !categories.some((c) => c.id === i.category_id)) }].filter((g) => g.items.length);
  const groupIds = groups.map((g) => g.id).join();

  // Highlight the category being read and keep it in view in the strip.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = (nav.current?.getBoundingClientRect().bottom ?? 0) + 40;
      const secs = [...document.querySelectorAll<HTMLElement>("[data-sec]")];
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const now = atEnd ? secs.at(-1) : secs.filter((x) => x.getBoundingClientRect().top <= line).at(-1) ?? secs[0];
      if (now) setActive(Number(now.dataset.sec));
    };
    const onScroll = () => { frame ||= requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, [groupIds, order]);
  useEffect(() => {
    const strip = nav.current?.querySelector<HTMLElement>(".gm-cats"), el = strip?.querySelector<HTMLElement>(".on");
    if (strip && el) strip.scrollTo({ left: el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
  }, [active]);
  const goTo = (id: number) => {
    const el = document.querySelector<HTMLElement>(`[data-sec="${id}"]`);
    if (el && nav.current) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - nav.current.offsetHeight + 6, behavior: "smooth" });
  };

  if (order) {
    const at = order.status === "billed" ? 3 : STEPS.findIndex(([k]) => k === order.status);
    return (
      <div className="gm" style={theme as React.CSSProperties}>
        <Head business={business} table={f.table} />
        <div className="gm-card">
          <p className="gm-muted">Order #{order.id}</p>
          <h2 aria-live="polite">{STATUS[order.status] || order.status}</h2>
          {order.status !== "cancelled" && <ol className="gm-steps">{STEPS.map(([k, label], n) => <li key={k} className={n <= at ? "on" : ""}>{label}</li>)}</ol>}
          <p>Total <b>₹{order.total.toLocaleString("en-IN")}</b>. Please pay at the counter.</p>
          <button className="gm-btn" onClick={() => setOrder(null)}>Order something else</button>
        </div>
      </div>
    );
  }

  return (
    <div className="gm" style={theme as React.CSSProperties}>
      <Head business={business} table={table} />
      {items.length === 0 ? <div className="gm-card">The menu is being set up. Please ask the staff.</div> : <>
        <div className="gm-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
          <input type="search" aria-label="Search the menu" placeholder="Search for a dish or ingredient" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="gm-nav" ref={nav}>
          {groups.length > 1 && <div className="gm-cats">{groups.map((g) => (
            <button key={g.id} className={`gm-cat${active === g.id ? " on" : ""}`} aria-current={active === g.id || undefined} onClick={() => goTo(g.id)}>
              <DishArt name={g.id ? "" : g.items[0].name} category={g.name} hint={g.items[0].name} image={g.items.find((i) => i.image)?.image} />{g.name}
            </button>))}</div>}
        </div>
          {filters.length > 0 && <div className="gm-chips">{filters.map(([k, label]) => (
            <button key={k} className={`gm-chip${only[k] ? " on" : ""}`} aria-pressed={!!only[k]}
              onClick={() => setOnly((o) => ({ ...o, [k]: !o[k], ...(k === "spicy" ? { mild: false } : k === "mild" ? { spicy: false } : {}) }))}>{label}</button>))}</div>}
      </>}
      {items.length > 0 && groups.length === 0 && <div className="gm-none"><h2>No dishes found</h2><p className="gm-muted">Try another word or remove a filter.</p><button className="gm-link" onClick={() => { setQ(""); setOnly({}); }}>Show the full menu</button></div>}
      {groups.map((g) => (
        <section key={g.id} className="gm-sec" data-sec={g.id}>
          <div className="gm-sec-h"><h2>{g.name}</h2><span>{g.items.length}</span></div>
          {g.items.map((i) => (
            <article key={i.id} className={`gm-item${i.available ? "" : " off"}`}>
              <button type="button" className="gm-open" aria-haspopup="dialog" onClick={() => setDish(i)}>
                <span className="gm-top"><span className={`ftype ${i.veg ? "veg" : i.egg ? "egg" : "nv"}`} role="img" aria-label={typeName(i)} />{i.bestseller && <span className="gm-tag">★ Bestseller</span>}</span>
                <span className="gm-name">{i.name}</span>
                {business.prices && <span className="gm-price">₹{i.price.toLocaleString("en-IN")}</span>}
                <Badges i={i} />
                {i.description && <span className="gm-desc">{i.description}</span>}
                <span className="gm-more">Dish details</span>
              </button>
              <div className="gm-pic">
                <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => setDish(i)}><DishArt name={i.name} category={g.name} image={i.image} /></button>
                {(!i.available || business.ordering) && <div className="gm-act">{adder(i)}</div>}
              </div>
            </article>
          ))}
        </section>
      ))}
      {business.footer && <p className="gm-muted gm-foot">{business.footer}</p>}
      {business.ordering && count > 0 && !sheet && !dish && <button className="gm-bar" onClick={() => setSheet(true)}><span><small>{count} item{count > 1 ? "s" : ""} added</small>₹{total.toLocaleString("en-IN")}</span><span>View order →</span></button>}
      {dish && (
        <div className="gm-bg" onClick={() => setDish(null)}>
          <div className="gm-sheet gm-dish" role="dialog" aria-modal="true" aria-label={dish.name} onClick={(e) => e.stopPropagation()}>
            <DishArt name={dish.name} category={catName(dish)} image={dish.image} />
            <button type="button" className="gm-x" aria-label="Close" autoFocus onClick={() => setDish(null)}>✕</button>
            <h2>{dish.name}</h2>
            {dish.description && <p>{dish.description}</p>}
            <dl className="gm-facts">
              <div><dt>Type</dt><dd><span className={`ftype ${dish.veg ? "veg" : dish.egg ? "egg" : "nv"}`} /> {typeName(dish)}</dd></div>
              <div><dt>Spice</dt><dd>{dish.spice > 0 && <span aria-hidden="true">{"🌶".repeat(dish.spice)} </span>}{SPICE[dish.spice]}</dd></div>
              <div><dt>Jain</dt><dd>{dish.jain === "yes" ? "Yes, no onion or garlic" : dish.jain ? JAIN[dish.jain] : "Please ask the staff"}</dd></div>
              {dish.ingredients && <div className="wide"><dt>Ingredients</dt><dd>{dish.ingredients}</dd></div>}
            </dl>
            <p className="gm-muted" style={{ fontSize: 13.5 }}>Allergic to something? Please tell the staff before you order.</p>
            <div className="gm-line gm-buy">{business.prices ? <b>₹{dish.price.toLocaleString("en-IN")}</b> : <span />}{adder(dish)}</div>
          </div>
        </div>
      )}
      {business.ordering && sheet && count > 0 && (
        <div className="gm-bg" onClick={() => setSheet(false)}>
        <div className="gm-sheet" role="dialog" aria-modal="true" aria-label="Your order" onClick={(e) => e.stopPropagation()}>
          <div className="gm-line"><h2>Your order</h2><button type="button" className="gm-x" aria-label="Close" onClick={() => setSheet(false)}>✕</button></div>
          <div className="gm-cart">
          {items.filter((i) => qty[i.id]).map((i) => <div key={i.id} className="gm-line"><span className="nm">{i.name}</span>{step === "details" && !running ? adder(i) : <span>× {qty[i.id]}</span>}<span>₹{(qty[i.id] * i.price).toLocaleString("en-IN")}</span></div>)}
          <div className="gm-line"><b>Total</b><b>₹{total.toLocaleString("en-IN")}</b></div>
          </div>
          <input placeholder="Table number (if dining in)" value={f.table} readOnly={!!table} title={table ? "Set by the QR code on your table" : undefined} onChange={(e) => setF({ ...f, table: e.target.value })} maxLength={30} />
          {running ? <>
            <p style={{ margin: 0 }}>You already have an unpaid order{running.total ? <> of <b>₹{running.total.toLocaleString("en-IN")}</b></> : null}. How would you like to pay for this one?</p>
            <button type="button" className="gm-btn" disabled={busy} onClick={() => place("join")}>{busy ? "Placing…" : "Add to my running bill"}</button>
            <button type="button" className="gm-btn ghost" disabled={busy} onClick={() => place("separate")}>Make a separate bill</button>
          </> : step === "details" ? <>
            <input placeholder="Your name *" required autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} />
            <input placeholder="Mobile number *" required type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} maxLength={15} />
            <textarea placeholder="Anything we should know?" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={300} rows={2} />
            {otp && <p className="gm-muted" style={{ margin: 0, fontSize: 14 }}>We&apos;ll send a 6-digit code to this number to confirm your order.</p>}
          </> : <>
            {!testCode && <p>Enter the 6-digit code sent to <b>{f.phone}</b> to confirm your order.</p>}
            {testCode && (
              <div className="gm-test" role="status">
                <span>Test mode: no message is sent to your phone. Your code is</span>
                <b>{testCode}</b>
                <button type="button" className="gm-link" onClick={() => setCode(testCode)}>Fill in this code</button>
              </div>
            )}
            <input placeholder="6-digit code" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} style={{ letterSpacing: 6, fontSize: 20, textAlign: "center" }} />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
              <button type="button" className="gm-link" onClick={() => { setStep("details"); setErr(""); }}>Change details</button>
              <button type="button" className="gm-link" disabled={busy} onClick={sendCode}>Resend code</button>
            </div>
          </>}
          <input tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999 }} value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
          {err && <p style={{ color: "#c0392b" }}>{err}</p>}
          {running ? <button type="button" className="gm-link" disabled={busy} onClick={() => { setRunning(null); setErr(""); }}>Back</button> : <div style={{ display: "flex", gap: 10 }}>
            <button className="gm-btn ghost" onClick={() => (step === "code" ? setStep("details") : setSheet(false))}>Back</button>
            {step === "code"
              ? <button className="gm-btn" disabled={busy || code.length !== 6} onClick={() => place()}>{busy ? "Confirming…" : "Confirm order"}</button>
              : otp
                ? <button className="gm-btn" disabled={busy} onClick={sendCode}>{busy ? "Sending code…" : "Continue"}</button>
                : <button className="gm-btn" disabled={busy} onClick={() => place()}>{busy ? "Placing…" : "Place order"}</button>}
          </div>}
        </div>
        </div>
      )}
    </div>
  );
}
