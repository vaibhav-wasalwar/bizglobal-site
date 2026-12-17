"use client";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState } from "react";
import { lifeParts, makesLabel, showQty, toBase, UNITS, type Unit } from "@/lib/stock-units";
import { artFor, GROUPS } from "@/lib/stock-art";
import type { ActionState } from "../actions";
import { addPurchase, countStock, removePurchase, saveRecipe } from "./actions";
import { Photo, Screen } from "./screen";

export type Opt = { id: number; name: string; unit: Unit; life: number | null; cost: number };
type Act = (s: ActionState, f: FormData) => Promise<ActionState>;
const rupees = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: v < 10 ? 2 : 0 })}`;
const uid = () => Math.random().toString(36).slice(2);
const plural = (u: Unit) => (u === "g" ? "kg" : u === "ml" ? "litres" : "pieces");

function UnitPick({ unit, value, onChange, name, label = "Unit" }: { unit: Unit; value?: string; onChange?: (v: string) => void; name?: string; label?: string }) {
  return (
    <select name={name} aria-label={label} {...(onChange ? { value, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value) } : {})}>
      {UNITS[unit].opts.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}
    </select>
  );
}

/** Sends a form to a server action and keeps what was typed (a plain form action would clear the boxes, also after an error). */
function useSend(action: Act) {
  const [state, run, pending] = useActionState(action, {});
  const send = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); };
  return [state, send, pending] as const;
}
/** The same for a form in a pop-up: once saved, the pop-up closes. */
function usePopSend(action: Act, close: string) {
  const router = useRouter();
  return useSend(async (s, f) => { const r = await action(s, f); if (r.ok) router.push(close, { scroll: false }); return r; });
}

function Status({ s }: { s: ActionState }) {
  return <>{s.error && <div className="msg err" role="alert">{s.error}</div>}{s.ok && s.message && <div className="msg ok" role="status">{s.message}</div>}</>;
}
const Save = ({ pending, label }: { pending: boolean; label: string }) => <button className="app-btn pri iv-save" disabled={pending}>{pending ? "Saving…" : label}</button>;

export function StockForm({ action, submit, close, children }: { action: Act; submit: string; close: string; children: React.ReactNode }) {
  const [state, send, pending] = usePopSend(action, close);
  return <form onSubmit={send} className="form">{children}<Status s={state} /><Save pending={pending} label={submit} /></form>;
}

/** Cuts a picture to a small square, so it loads fast and needs no separate storage. */
async function smallPhoto(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const c = document.createElement("canvas"), side = Math.min(img.naturalWidth, img.naturalHeight);
    c.width = c.height = 120;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff"; x.fillRect(0, 0, 120, 120);
    x.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 120, 120);
    return c.toDataURL("image/jpeg", 0.8);
  } finally { URL.revokeObjectURL(url); }
}

export type EditItem = { id: number; name: string; code: string; group: string; photo: string; unit: Unit; low: number; life: number | null; cost: number };
/** Fields to add an item, or to change `item`. */
export function ItemFields({ item }: { item?: EditItem }) {
  const [name, setName] = useState(item?.name ?? "");
  const [picked, setPicked] = useState<string | null>(item?.group || null);
  const [unit, setUnit] = useState<Unit>(item?.unit ?? "g");
  const [photo, setPhoto] = useState(item?.photo ?? "");
  const [bad, setBad] = useState(false);
  const group = picked ?? artFor(name).group; // guessed from the name until a group is picked
  const many = plural(unit);
  return (
    <>
      <div className="iv-pic">
        <Photo name={name} group={group} src={photo} />
        <label className="app-btn sm">{photo ? "Change photo" : "Add photo"}<input type="file" accept="image/*" className="iv-sr" onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = "";
          if (f) try { setPhoto(await smallPhoto(f)); setBad(false); } catch { setBad(true); }
        }} /></label>
        {photo && <button type="button" className="iv-link" onClick={() => setPhoto("")}>Remove</button>}
        <input type="hidden" name="photo" value={photo} />
      </div>
      {bad && <div className="msg err" role="alert">That photo can&apos;t be opened. Try a JPG or PNG.</div>}
      <div className="row">
        <label>Item name<input name="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Chicken, milk, buns…" /></label>
        <label>Group<select name="group" value={group} onChange={(e) => setPicked(e.target.value)}><option value="">Pick a group</option>{GROUPS.map((g) => <option key={g}>{g}</option>)}</select></label>
      </div>
      {item ? <input type="hidden" name="id" value={item.id} /> : (
        <>
          <div className="row">
            <label>Measured in<select name="unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}><option value="g">kg / grams</option><option value="ml">litres / ml</option><option value="pcs">pieces</option></select></label>
            <label>On the shelf now ({many})<input name="qty" type="number" min={0} step="any" inputMode="decimal" placeholder="0" /></label>
          </div>
        </>
      )}
      <label>Price per {UNITS[unit].big} ₹<input name="price" type="number" min={0} step="any" inputMode="decimal" defaultValue={item?.cost ? Math.round(item.cost * UNITS[unit].bigSize * 100) / 100 : ""} placeholder="Optional" /></label>
      <div className="row">
        <label>Low stock below ({many})<input name="low" type="number" min={0} step="any" inputMode="decimal" defaultValue={item?.low ? item.low / UNITS[unit].bigSize : ""} placeholder="e.g. 2" /></label>
        <LifeFields life={item?.life ?? null} />
      </div>
      {item && <label>Item code<input name="code" maxLength={20} defaultValue={item.code} placeholder="Filled in by itself" /></label>}
    </>
  );
}

function LifeFields({ life }: { life: number | null }) {
  const p = lifeParts(life);
  return (
    <label>Use within
      <span className="iv-pair"><input name="life" type="number" min={1} step="1" inputMode="numeric" defaultValue={p.n} placeholder="No expiry" /><select name="life_unit" defaultValue={p.u} aria-label="Days or hours"><option value="days">days</option><option value="hours">hours</option></select></span>
    </label>
  );
}

/** Item + quantity in that item's own units (wastage form). */
export function ItemQty({ items, start }: { items: Opt[]; start: number }) {
  const [id, setId] = useState(items.some((i) => i.id === start) ? String(start) : "");
  const it = items.find((i) => String(i.id) === id);
  return (
    <div className="row">
      <label>Item<select name="item_id" required value={id} onChange={(e) => setId(e.target.value)}><option value="">Pick an item</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
      <label>How much<span className="iv-pair"><input name="qty" type="number" min={0} step="any" required inputMode="decimal" /><UnitPick key={it?.unit ?? "g"} name="unit" unit={it?.unit ?? "g"} /></span></label>
    </div>
  );
}

type PLine = { k: string; item_id: string; qty: string; unit: string; total: string; life: string; life_unit: string };
const newLine = (it?: Opt, k = uid()): PLine => {
  const p = lifeParts(it?.life ?? null);
  return { k, item_id: it ? String(it.id) : "", qty: "", unit: UNITS[it?.unit ?? "g"].opts[0].v, total: "", life: p.n, life_unit: p.u };
};

export function PurchaseForm({ items, suppliers, today, start, close }: { items: Opt[]; suppliers: string[]; today: string; start: number; close: string }) {
  const [lines, setLines] = useState<PLine[]>(() => [newLine(items.find((i) => i.id === start), "first")]);
  const [state, send, pending] = usePopSend(addPurchase, close);
  const set = (k: string, p: Partial<PLine>) => setLines((l) => l.map((x) => (x.k === k ? { ...x, ...p } : x)));
  const total = lines.reduce((s, l) => s + (Number(l.total) || 0), 0);
  return (
    <form onSubmit={send} className="form">
      {lines.map((l, n) => {
        const it = items.find((i) => String(i.id) === l.item_id);
        return (
          <fieldset key={l.k} className="iv-line">
            <legend className="iv-sr">Item {n + 1}</legend>
            {lines.length > 1 && <div className="iv-linehead"><b>Item {n + 1}</b><button type="button" className="iv-link" onClick={() => setLines((x) => x.filter((y) => y.k !== l.k))}>Remove</button></div>}
            <div className="iv-buy">
              <label>Item<select value={l.item_id} onChange={(e) => { const x = newLine(items.find((i) => String(i.id) === e.target.value)); set(l.k, { item_id: x.item_id, unit: x.unit, life: x.life, life_unit: x.life_unit }); }}><option value="">Pick an item</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
              <label>Quantity<span className="iv-pair"><input type="number" min={0} step="any" inputMode="decimal" value={l.qty} onChange={(e) => set(l.k, { qty: e.target.value })} /><UnitPick unit={it?.unit ?? "g"} value={l.unit} onChange={(v) => set(l.k, { unit: v })} /></span></label>
              <label>Price paid ₹<input type="number" min={0} step="any" inputMode="decimal" value={l.total} onChange={(e) => set(l.k, { total: e.target.value })} /></label>
              <label>Use within<span className="iv-pair"><input type="number" min={1} step="1" inputMode="numeric" placeholder="No expiry" value={l.life} onChange={(e) => set(l.k, { life: e.target.value })} /><select aria-label="Days or hours" value={l.life_unit} onChange={(e) => set(l.k, { life_unit: e.target.value })}><option value="days">days</option><option value="hours">hours</option></select></span></label>
            </div>
          </fieldset>
        );
      })}
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />
      <div className="iv-sum"><button type="button" className="iv-link" onClick={() => setLines((l) => [...l, newLine()])}>+ Add another item</button>{lines.length > 1 && <b>Total {rupees(total)}</b>}</div>
      <div className="row">
        <label>Supplier<input name="supplier" list="iv-sup" maxLength={120} placeholder="Optional" /></label>
        <label>Date<input name="date" type="date" required max={today} defaultValue={today} /></label>
      </div>
      <datalist id="iv-sup">{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
      <Status s={state} /><Save pending={pending} label="Save Purchase" />
    </form>
  );
}

export function RemovePurchase({ id }: { id: number }) {
  const [state, run, pending] = useActionState(removePurchase, {});
  return (
    <form action={run} onSubmit={(e) => { if (!confirm("Remove this purchase and take its stock back out?")) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} /><button disabled={pending}>Remove purchase</button>
      {state.error && <div className="msg err" role="alert">{state.error}</div>}
    </form>
  );
}

export type RLine = { item_id: number; qty: number };
type RRow = { k: string; item_id: string; qty: string; unit: string };
const toRow = (l: RLine, items: Opt[], k: string): RRow => {
  const u: Unit = items.find((i) => i.id === l.item_id)?.unit ?? "g", o = UNITS[u].opts[u === "pcs" || l.qty >= 1000 ? 0 : 1];
  return { k, item_id: String(l.item_id), qty: String(l.qty / o.size), unit: o.v };
};
const blankR = (k = uid()): RRow => ({ k, item_id: "", qty: "", unit: "g" });

export function RecipeForm({ dish, start, items, close }: { dish: number; start: RLine[]; items: Opt[]; close: string }) {
  const [rows, setRows] = useState<RRow[]>(() => (start.length ? start.map((l, i) => toRow(l, items, `s${i}`)) : [blankR("first")]));
  const [state, send, pending] = usePopSend(saveRecipe, close);
  const set = (k: string, p: Partial<RRow>) => setRows((l) => l.map((x) => (x.k === k ? { ...x, ...p } : x)));
  const info = rows.map((r) => { const it = items.find((i) => String(i.id) === r.item_id); return { it, q: it ? toBase(r.qty, r.unit, it.unit) : null }; });
  const used = info.filter((x) => x.it && x.q);
  const cost = used.reduce((s, x) => s + x.it!.cost * x.q!, 0);
  const unpriced = used.filter((x) => !x.it!.cost).map((x) => x.it!.name);
  return (
    <form onSubmit={send} className="form">
      <p className="muted" style={{ margin: 0 }}>What goes into one dish?</p>
      {rows.map((r, n) => {
        const { it, q } = info[n], u: Unit = it?.unit ?? "g";
        return (
          <fieldset key={r.k} className="iv-rec">
            <legend className="iv-sr">Ingredient {n + 1}</legend>
            <select aria-label="Ingredient" value={r.item_id} onChange={(e) => {
              const nu = items.find((i) => String(i.id) === e.target.value)?.unit ?? "g";
              set(r.k, { item_id: e.target.value, ...(nu !== u ? { unit: UNITS[nu].opts[nu === "pcs" ? 0 : 1].v } : {}) });
            }}><option value="">Pick an item</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
            <span className="iv-pair"><input type="number" min={0} step="any" inputMode="decimal" aria-label="Quantity in one dish" value={r.qty} onChange={(e) => set(r.k, { qty: e.target.value })} /><UnitPick unit={u} value={r.unit} onChange={(v) => set(r.k, { unit: v })} /></span>
            <button type="button" className="iv-icon" aria-label={`Remove ${it?.name ?? "ingredient"}`} onClick={() => setRows((l) => (l.length > 1 ? l.filter((x) => x.k !== r.k) : [blankR()]))}>✕</button>
            {it && q && u !== "pcs" ? <span className="iv-makes">{makesLabel(q, u)}</span> : null}
          </fieldset>
        );
      })}
      <input type="hidden" name="dish" value={dish} /><input type="hidden" name="lines" value={JSON.stringify(rows.map(({ item_id, qty, unit }) => ({ item_id, qty, unit })))} />
      <div><button type="button" className="iv-link" onClick={() => setRows((l) => [...l, blankR()])}>+ Add ingredient</button></div>
      {cost > 0 && <div className="iv-sum iv-cost"><span>Cost to make one</span><b>{rupees(cost)}</b></div>}
      {unpriced.length > 0 && <p className="muted iv-small" style={{ margin: 0 }}>No price yet for {unpriced.join(", ")}. It fills in when you add a purchase.</p>}
      <Status s={state} /><Save pending={pending} label="Save Recipe" />
    </form>
  );
}

export type CountItem = { id: number; name: string; group: string; photo: string; unit: Unit; stock: number; started: boolean };
const startUnit = (i: CountItem) => UNITS[i.unit].opts[i.unit !== "pcs" && i.started && i.stock > 0 && i.stock < 1000 ? 1 : 0].v;

/** Boxes for what is on the shelf, with the difference to what the app thinks. */
function useCount() {
  const [typed, setTyped] = useState<Record<number, { v?: string; u?: string }>>({});
  const put = (id: number, p: { v?: string; u?: string }) => setTyped((t) => ({ ...t, [id]: { ...t[id], ...p } }));
  const box = (i: CountItem) => (
    <span className="iv-shelf"><input name={`c_${i.id}`} type="number" min={0} step="any" inputMode="decimal" aria-label={`${i.name} on the shelf`} value={typed[i.id]?.v ?? ""} onChange={(e) => put(i.id, { v: e.target.value })} />
      <UnitPick unit={i.unit} name={`u_${i.id}`} label={`Unit for ${i.name}`} value={typed[i.id]?.u ?? startUnit(i)} onChange={(v) => put(i.id, { u: v })} /></span>
  );
  const diff = (i: CountItem) => {
    const q = toBase(typed[i.id]?.v ?? "", typed[i.id]?.u ?? startUnit(i), i.unit);
    if (q === null) return null;
    if (!i.started) return <span className="iv-ok">First stock</span>;
    const d = Math.round((q - i.stock) * 1000) / 1000;
    return d === 0 ? <span className="iv-ok">✓ Same</span> : <span className={d < 0 ? "iv-late" : "iv-soon"}>{showQty(Math.abs(d), i.unit)} {d < 0 ? "less" : "more"}</span>;
  };
  return { box, diff, clear: () => setTyped({}) };
}

export function CountScreen({ items, last }: { items: CountItem[]; last: string }) {
  const c = useCount();
  const [state, send, pending] = useSend(async (s, f) => { const r = await countStock(s, f); if (r.ok) c.clear(); return r; });
  return (
    <form onSubmit={send} data-save="">
      <Screen cls="iv-count" title="Stock count" sub={<>Once a week, type what is really on the shelf. Leave empty to skip.{last && ` Last count: ${last}.`}</>} find="Search item" paged={false} empty=""
        action={<button className="app-btn pri" disabled={pending}>{pending ? "Saving…" : "Save Count"}</button>}
        note={(state.error || state.ok) && <div style={{ marginBottom: 16 }}><Status s={state} /></div>}
        heads={["Photo", "Item name", "App says", "On the shelf", "Difference"]}
        rows={items.map((i) => ({ key: i.id, find: i.name, cells: [<Photo key="p" name={i.name} group={i.group} src={i.photo} />, <b key="n">{i.name}</b>, i.started ? showQty(i.stock, i.unit) : <span className="muted">Not entered</span>, c.box(i), c.diff(i)] }))} />
      {/* On a small screen the list is long, so the button and its message are also at its end */}
      <div className="iv-endsave"><Status s={state} /><button className="app-btn pri iv-save" disabled={pending}>{pending ? "Saving…" : "Save Count"}</button></div>
    </form>
  );
}

/** Corrects the stock of one item. */
export function CountOne({ item, close }: { item: CountItem; close: string }) {
  const c = useCount();
  return (
    <StockForm action={countStock} submit="Save" close={close}>
      <p className="muted" style={{ margin: 0 }}>{item.started ? `The app says ${showQty(item.stock, item.unit)}. ` : ""}How much is really on the shelf?</p>
      <div className="iv-one">{c.box(item)}{c.diff(item)}</div>
    </StockForm>
  );
}

/** A button that asks first. */
export function ConfirmForm({ action, ask, label, fields, className = "app-btn sm", close }: { action: (f: FormData) => Promise<void>; ask: string; label: string; fields: Record<string, string | number>; className?: string; close?: string }) {
  const router = useRouter();
  return (
    <form action={async (f) => { await action(f); if (close) router.push(close, { scroll: false }); }} onSubmit={(e) => { if (!confirm(ask)) e.preventDefault(); }}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className={className}>{label}</button>
    </form>
  );
}
