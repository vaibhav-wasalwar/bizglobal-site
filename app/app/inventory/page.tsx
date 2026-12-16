import Link from "next/link";
import Modal from "@/components/Modal";
import { requireSql } from "@/lib/db";
import { bizId, fmtDate, inr, n, requireModule, todayIST } from "@/lib/biz";
import { closeExpired, expiringBatches, itemExtras, itemStatus, listItems, HOUR, WASTE_REASONS, type Item } from "@/lib/inventory";
import { fromNow, showQty, type Unit } from "@/lib/stock-units";
import { INVENTORY_TABS } from "../nav";
import { addWaste, finishBatch, removeItem, removeWaste, saveItem } from "./actions";
import { ConfirmForm, CountOne, CountScreen, ItemFields, ItemQty, PurchaseForm, RecipeForm, RemovePurchase, StockForm, type CountItem, type Opt, type RLine } from "./forms";
import { DishPick, Pencil, Photo, RowMenu, Screen } from "./screen";
import "./inventory.css";

export const metadata = { title: "Inventory" };
type Row = Record<string, string | number | boolean | Date | null>;
type Full = Item & { photo: string; bought: string };
type Query = { tab?: string; item?: string; history?: string; fix?: string; dish?: string; add?: string };
const url = (tab: string, more = "") => `/app/inventory?tab=${tab}${more}`;
const money = (v: number) => inr(Math.round(v));
const day = (s: unknown) => new Date(`${String(s)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const dayOf = (d: string | number | Date) => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const opts = (items: Full[]): Opt[] => items.map(({ id, name, unit, life, cost }) => ({ id, name, unit, life, cost }));
const toCount = ({ id, name, group, photo, unit, stock, started }: Full): CountItem => ({ id, name, group, photo, unit, stock, started });
const Add = ({ href, children }: { href: string; children: React.ReactNode }) => <Link className="app-btn pri" scroll={false} href={href}>{children}</Link>;

export default async function Inventory({ searchParams }: { searchParams: Promise<Query> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  await requireModule("inventory");
  const tab = sp.tab === "expiry" ? "expiry" : INVENTORY_TABS.find((t) => t.tab === sp.tab)?.tab ?? "stock";
  await closeExpired(id);
  const [list, extra] = await Promise.all([listItems(id), itemExtras(id)]);
  const items: Full[] = list.map((i) => ({ ...i, photo: "", bought: "", ...extra.get(i.id) }));
  const one = (v?: string) => (tab === "stock" ? items.find((i) => i.id === Number(v)) : undefined);
  const edit = one(sp.item), past = one(sp.history), fix = one(sp.fix);
  return (
    <>
      <nav className="chips iv-tabs" aria-label="Inventory sections">{INVENTORY_TABS.map((t) => <Link key={t.tab} href={url(t.tab)} className={tab === t.tab ? "on" : ""} aria-current={tab === t.tab ? "page" : undefined}>{t.label}</Link>)}</nav>
      {items.length === 0 && tab !== "waste" ? <Start /> : tab === "stock" ? <Stock items={items} />
        : tab === "purchases" ? <Purchases id={id} items={items} add={sp.add} /> : tab === "recipes" ? <Recipes id={id} items={items} open={Number(sp.dish) || 0} add={!!sp.add} />
        : tab === "expiry" ? <Expiry id={id} items={items} /> : tab === "waste" ? <Waste id={id} items={items} add={sp.add} />
        : <CountScreen items={items.map(toCount)} last={lastCount(items)} />}
      {tab === "stock" && sp.add && <Modal title="Add item" close={url("stock")}><StockForm action={saveItem} submit="Save Item" close={url("stock")}><ItemFields /></StockForm></Modal>}
      {edit && <EditItem item={edit} />}
      {past && <History id={id} item={past} />}
      {fix && <Modal title={`${fix.name}: correct stock`} close={url("stock")}><CountOne key={fix.id} item={toCount(fix)} close={url("stock")} /></Modal>}
    </>
  );
}

const lastCount = (items: Full[]) => { const t = Math.max(0, ...items.map((i) => i.counted?.getTime() ?? 0)); return t ? dayOf(t) : ""; };

function Start() {
  return (
    <div className="app-card">
      <div className="iv-head"><div className="iv-title"><h1>Inventory</h1><p className="muted">Know what is in your kitchen, and what is about to run out.</p></div></div>
      <ol className="iv-steps">
        <li><b>Add your items</b>, like chicken or milk, with how much is on the shelf now.</li>
        <li><b>Add a recipe for each dish</b>, like 150 g chicken in one wrap. You do this once.</li>
        <li><b>Add what you buy.</b> Sales reduce the stock by themselves.</li>
      </ol>
      <Add href={url("stock", "&add=1")}>+ Add your first item</Add>
    </div>
  );
}

function OnHand({ i }: { i: Full }) {
  const s = itemStatus(i).key;
  if (s === "new") return <Link className="iv-link" scroll={false} href={url("stock", `&fix=${i.id}`)}>+ Add stock</Link>;
  if (s === "short") return <><span className="iv-late">Count needed</span><i className="iv-tri" /></>;
  const soon = i.nextExpiry && i.nextExpiry.getTime() - Date.now() < 24 * HOUR;
  return (
    <>
      {s === "out" ? <span className="iv-late">Finished</span> : <span className={s === "low" ? "iv-late" : ""}>{showQty(i.stock, i.unit)}</span>}
      {(s === "out" || s === "low") && <i className="iv-tri" role="img" aria-label="Low stock" />}
      {soon && <Link className="al-tag amber iv-tag" href={url("expiry")}>Use today</Link>}
    </>
  );
}

function Stock({ items }: { items: Full[] }) {
  return (
    <Screen cls="iv-list" title="Inventory" find="Search item" empty="" heads={["Code", "Photo", "Item name", "Group", "Last purchase", "On hand", "Actions"]}
      action={<><a className="app-btn" href="/api/biz/stock" download>Export</a><Add href={url("stock", "&add=1")}>+ Add Item</Add></>}
      rows={items.map((i) => ({ key: i.id, find: `${i.name} ${i.code} ${i.group}`, cells: [
        i.code || "–", <Photo key="p" name={i.name} group={i.group} src={i.photo} />, <b key="n">{i.name}</b>, i.group || "–", i.bought ? day(i.bought) : "–", <OnHand key="o" i={i} />,
        <div key="a" className="iv-acts">
          <Link className="iv-icon" scroll={false} href={url("stock", `&item=${i.id}`)} aria-label={`Edit ${i.name}`}><Pencil /></Link>
          <RowMenu label={`More for ${i.name}`}>
            <Link scroll={false} href={url("purchases", `&add=${i.id}`)}>Add purchase</Link><Link scroll={false} href={url("waste", `&add=${i.id}`)}>Log wastage</Link>
            <Link scroll={false} href={url("stock", `&fix=${i.id}`)}>Correct stock</Link><Link scroll={false} href={url("stock", `&history=${i.id}`)}>See history</Link>
          </RowMenu>
        </div>] }))} />
  );
}

function EditItem({ item }: { item: Full }) {
  const { id, name, code, group, photo, unit, low, life, cost } = item;
  return (
    <Modal title={`Edit ${name}`} close={url("stock")}>
      <StockForm key={id} action={saveItem} submit="Save Changes" close={url("stock")}><ItemFields item={{ id, name, code, group, photo, unit, low, life, cost }} /></StockForm>
      <div className="iv-remove"><ConfirmForm action={removeItem} fields={{ id }} label="Remove item" className="iv-link iv-late" close={url("stock")} ask={`Remove ${name} from your stock list${item.dishes ? ` and from ${item.dishes} ${item.dishes === 1 ? "recipe" : "recipes"}` : ""}? Past wastage stays in your totals.`} /></div>
    </Modal>
  );
}

const KIND: Record<string, string> = { opening: "First stock", purchase: "Purchase", sale: "Sale", waste: "Wastage", count: "Stock count" };
async function History({ id, item }: { id: number; item: Full }) {
  const moves = (await requireSql()`
    SELECT min(m.id) AS id, m.kind, m.reason, b.bill_no, sum(m.qty) AS qty, m.created_at, coalesce(u.name, '') AS who, coalesce(max(p.supplier), '') AS supplier
    FROM stock_moves m LEFT JOIN bills b ON b.id = m.bill_id LEFT JOIN users u ON u.id = m.created_by
    LEFT JOIN stock_batches s ON s.id = m.batch_id AND m.kind = 'purchase' LEFT JOIN stock_purchases p ON p.id = s.purchase_id
    WHERE m.item_id = ${item.id} AND m.business_id = ${id} GROUP BY m.kind, m.reason, m.bill_id, b.bill_no, m.created_at, u.name
    HAVING sum(m.qty) <> 0 ORDER BY m.created_at DESC, 1 DESC LIMIT 60`) as Row[];
  return (
    <Modal title={`${item.name}: history`} close={url("stock")} width={640}>
      {moves.length === 0 ? <p className="muted" style={{ margin: 0 }}>Nothing yet.</p> : (
        <div className="iv-scroll"><table><tbody>{moves.map((m) => (
          <tr key={String(m.id)}><td style={{ whiteSpace: "nowrap" }}>{fmtDate(m.created_at)}</td>
            <td>{m.kind === "sale" && m.bill_no ? `Bill ${m.bill_no}` : KIND[String(m.kind)]}<span className="muted iv-small">{[m.reason !== KIND[String(m.kind)] && m.reason, m.supplier, m.who].filter(Boolean).map((x) => ` · ${x}`).join("")}</span></td>
            <td className="iv-r">{n(m.qty) > 0 ? "+" : ""}{showQty(n(m.qty), item.unit)}</td></tr>
        ))}</tbody></table></div>
      )}
    </Modal>
  );
}

async function Purchases({ id, items, add }: { id: number; items: Full[]; add?: string }) {
  const sql = requireSql(), today = todayIST();
  const [list, sup, [month]] = (await Promise.all([
    sql`SELECT p.id, p.supplier, to_char(p.purchased_on, 'YYYY-MM-DD') AS day, p.total,
               jsonb_agg(jsonb_build_object('name', i.name, 'unit', i.unit, 'qty', b.qty) ORDER BY b.id) AS lines, bool_and(b.status = 'open' AND b.qty_left = b.qty) AS untouched
        FROM stock_purchases p JOIN stock_batches b ON b.purchase_id = p.id JOIN inventory_items i ON i.id = b.item_id
        WHERE p.business_id = ${id} AND p.status = 'saved' GROUP BY p.id ORDER BY p.purchased_on DESC, p.id DESC LIMIT 200`,
    sql`SELECT supplier FROM stock_purchases WHERE business_id = ${id} AND supplier <> '' GROUP BY 1 ORDER BY max(id) DESC LIMIT 50`,
    sql`SELECT coalesce(sum(total), 0) AS v FROM stock_purchases WHERE business_id = ${id} AND status = 'saved' AND purchased_on >= date_trunc('month', ${today}::date)::date`,
  ])) as unknown as [(Row & { lines: { name: string; unit: Unit; qty: number }[] })[], Row[], Row[]];
  return (
    <>
      <Screen cls="iv-buys" title="Purchases" sub={`${money(n(month.v))} spent this month`} find="Search purchase" empty="No purchases yet. Add what you buy, and it goes into stock."
        action={<Add href={url("purchases", "&add=new")}>+ Add Purchase</Add>} heads={["Date", "Supplier", "What you bought", "Paid", "Actions"]}
        rows={list.map((p) => {
          const what = p.lines.map((l) => `${l.name} ${showQty(Number(l.qty), l.unit)}`).join(", ");
          return { key: Number(p.id), find: `${p.supplier} ${what} ${day(p.day)}`, cells: [day(p.day), <b key="s">{String(p.supplier || "–")}</b>, <span key="w" className="iv-wrap">{what}</span>, inr(n(p.total)),
            <RowMenu key="a" label={`More for the purchase of ${what}`}>{p.untouched ? <RemovePurchase id={Number(p.id)} /> : <p>Some of it is used, so it can&apos;t be removed. Use Stock count to correct it.</p>}</RowMenu>] };
        })} />
      {/* "add" is the item's id when it comes from that item's menu, and "new" from the button above */}
      {add && <Modal title="Add purchase" close={url("purchases")}><PurchaseForm items={opts(items)} suppliers={sup.map((s) => String(s.supplier))} today={today} start={Number(add) || 0} close={url("purchases")} /></Modal>}
    </>
  );
}

async function Recipes({ id, items, open, add }: { id: number; items: Full[]; open: number; add: boolean }) {
  const sql = requireSql();
  const [dishes, lines] = (await Promise.all([
    sql`SELECT m.id, m.name, m.price, m.image_url, coalesce(c.name, '') AS category FROM menu_items m LEFT JOIN menu_categories c ON c.id = m.category_id
        WHERE m.business_id = ${id} ORDER BY c.sort NULLS LAST, c.id, m.sort, m.name`,
    sql`SELECT menu_item_id, item_id, qty FROM recipe_lines WHERE business_id = ${id} ORDER BY id`,
  ])) as [Row[], Row[]];
  const byId = new Map(items.map((i) => [i.id, i]));
  const rec = new Map<number, RLine[]>();
  for (const l of lines) { const k = Number(l.menu_item_id); rec.set(k, [...(rec.get(k) ?? []), { item_id: Number(l.item_id), qty: n(l.qty) }]); }
  const dish = dishes.find((d) => Number(d.id) === open);
  const unsure = lines.some((l) => { const i = byId.get(Number(l.item_id)); return !!i && !i.bought; });
  // Dishes that already have a recipe first, in menu order.
  const sorted = [...dishes].sort((a, b) => Number(rec.has(Number(b.id))) - Number(rec.has(Number(a.id))));
  return (
    <>
      <Screen cls="iv-recs" title="Recipes" sub={<>What goes into one dish. Stock goes down by itself when you sell it.{unsure && <> Costs marked &ldquo;about&rdquo; use a typed price, until you add a purchase of every ingredient.</>}</>} find="Search dish" heads={["Photo", "Dish", "Price", "Used in one dish", "Cost to make", "Actions"]}
        empty={<>Your menu is empty. Add dishes in <Link className="u" href="/app/qr-menu">QR menu</Link> first.</>} action={dishes.length > 0 && <Add href={url("recipes", "&add=1")}>+ Add Recipe</Add>}
        rows={sorted.map((d) => {
          const known = (rec.get(Number(d.id)) ?? []).map((l) => ({ ...l, it: byId.get(l.item_id) })).filter((l) => l.it) as (RLine & { it: Full })[];
          const cost = known.reduce((s, l) => s + l.qty * l.it.cost, 0), full = known.every((l) => l.it.cost > 0), guess = known.some((l) => !l.it.bought);
          const what = known.map((l) => `${l.it.name} ${showQty(l.qty, l.it.unit)}`).join(", "), edit = url("recipes", `&dish=${d.id}`);
          return { key: Number(d.id), find: `${d.name} ${d.category} ${what}`, cells: [<Photo key="p" name={String(d.name)} src={String(d.image_url)} dish />, <b key="n" className="iv-wrap">{String(d.name)}</b>, inr(n(d.price)),
            what ? <span key="w" className="iv-wrap">{what}</span> : <span key="w" className="muted">No recipe yet</span>, cost > 0 ? `${!full ? "from " : guess ? "about " : ""}${money(cost)}` : what ? "–" : "",
            what ? <Link key="a" className="iv-icon" scroll={false} href={edit} aria-label={`Edit the recipe of ${d.name}`}><Pencil /></Link> : <Link key="a" className="iv-link" scroll={false} href={edit} aria-label={`Add a recipe for ${d.name}`}>+ Add</Link>] };
        })} />
      {dish ? <Modal title={String(dish.name)} close={url("recipes")}><RecipeForm key={String(dish.id)} dish={Number(dish.id)} start={rec.get(Number(dish.id)) ?? []} items={opts(items)} close={url("recipes")} /></Modal>
        : add && <Modal title="Add recipe" close={url("recipes")}><div className="form"><DishPick dishes={dishes.filter((d) => !rec.has(Number(d.id))).map((d) => ({ id: Number(d.id), name: String(d.name) }))} /></div></Modal>}
    </>
  );
}

/** Opened from "Use today" and from the alerts. */
async function Expiry({ id, items }: { id: number; items: Full[] }) {
  const list = await expiringBatches(id);
  return (
    <Screen cls="iv-first" title="Use first" sub="Whatever is left after its expiry moves to wastage by itself." find="Search item" empty="Nothing in stock has an expiry date." heads={["Photo", "Item name", "Left", "Expires", "Actions"]}
      rows={list.map((b) => {
        const ms = b.expires.getTime() - Date.now(), i = items.find((x) => x.name === b.name);
        return { key: b.id, find: b.name, cells: [<Photo key="p" name={b.name} group={i?.group} src={i?.photo} />, <b key="n">{b.name}</b>, showQty(b.left, b.unit),
          <span key="e" className={ms < 24 * HOUR ? "iv-late" : ms < 72 * HOUR ? "iv-soon" : ""} title={fmtDate(b.expires)}>{fromNow(ms)}</span>,
          <div key="a" className="iv-acts">
            <ConfirmForm action={finishBatch} fields={{ id: b.id, how: "used" }} label="Used up" className="iv-link" ask={`Mark the last ${showQty(b.left, b.unit)} of ${b.name} as used up? It won't count as waste.`} />
            <ConfirmForm action={finishBatch} fields={{ id: b.id, how: "waste" }} label="Throw away" className="iv-link" ask={`Throw away ${showQty(b.left, b.unit)} of ${b.name}? It is logged as waste.`} />
          </div>] };
      })} />
  );
}

const byUnit = (r: Row) => (["g", "ml", "pcs"] as const).filter((u) => n(r[u]) > 0.0005)
  .map((u) => (u === "pcs" ? showQty(n(r[u]), u) : `${(n(r[u]) / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} ${u === "g" ? "kg" : "L"}`)).join(" + ");

async function Waste({ id, items, add }: { id: number; items: Full[]; add?: string }) {
  const sql = requireSql();
  const [[sum], list] = (await Promise.all([
    sql`SELECT coalesce(-sum(m.cost), 0) AS cost, coalesce(-sum(m.qty) FILTER (WHERE i.unit = 'g'), 0) AS g, coalesce(-sum(m.qty) FILTER (WHERE i.unit = 'ml'), 0) AS ml, coalesce(-sum(m.qty) FILTER (WHERE i.unit = 'pcs'), 0) AS pcs
        FROM stock_moves m JOIN inventory_items i ON i.id = m.item_id
        WHERE m.business_id = ${id} AND m.kind = 'waste' AND (m.created_at AT TIME ZONE 'Asia/Kolkata')::date >= date_trunc('month', ${todayIST()}::date)::date`,
    sql`SELECT i.id AS item_id, i.name, i.item_group, i.unit, m.reason, m.ref, min(m.id) AS id, -sum(m.qty) AS q, -sum(m.cost) AS cost, m.created_at AS at FROM stock_moves m JOIN inventory_items i ON i.id = m.item_id
        WHERE m.business_id = ${id} AND m.kind = 'waste' GROUP BY i.id, m.reason, m.ref, m.created_at HAVING sum(m.qty) < 0 ORDER BY m.created_at DESC LIMIT 200`,
  ])) as [Row[], Row[]];
  const qty = byUnit(sum);
  return (
    <>
      <Screen cls="iv-waste" title="Wastage" sub={`${money(n(sum.cost))} wasted this month${qty && ` (${qty})`}`} find="Search item" empty="Nothing wasted yet. Stock that expires shows up here by itself."
        action={items.length > 0 && <Add href={url("waste", "&add=new")}>+ Log Wastage</Add>} heads={["Date", "Photo", "Item name", "Quantity", "Reason", "Loss", "Actions"]}
        rows={list.map((w) => {
          const what = showQty(n(w.q), w.unit as Unit);
          return { key: Number(w.id), find: `${w.name} ${w.reason}`, cells: [dayOf(w.at as Date), <Photo key="p" name={String(w.name)} group={String(w.item_group)} src={items.find((i) => i.id === Number(w.item_id))?.photo} />, <b key="n">{String(w.name)}</b>, what,
            w.reason === "Expired" ? <span key="r" className="al-tag amber iv-tag">Expired</span> : String(w.reason), money(n(w.cost)),
            w.ref ? <ConfirmForm key="a" action={removeWaste} fields={{ ref: String(w.ref) }} label="Undo" className="iv-link" ask={`Undo this entry and put ${what} of ${w.name} back in stock?`} /> : ""] };
        })} />
      {add && items.length > 0 && <Modal title="Log wastage" close={url("waste")}>
        <StockForm action={addWaste} submit="Save Wastage" close={url("waste")}>
          <ItemQty items={opts(items)} start={Number(add) || 0} />
          <label>What happened?<select name="reason">{WASTE_REASONS.map((r) => <option key={r}>{r}</option>)}</select></label>
        </StockForm>
      </Modal>}
    </>
  );
}
