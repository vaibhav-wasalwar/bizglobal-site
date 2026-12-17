import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { bizId, requireModule } from "@/lib/biz";
import { menuPath } from "@/lib/public-link";
import { qrDataUrl, siteOrigin } from "@/lib/qr";
import { MENU_COLUMNS } from "@/lib/menu-io";
import { JAIN, SPICE, toJain, toSpice } from "@/lib/dish-info";
import { loadStandee } from "@/lib/standee-db";
import { inkOn } from "@/lib/standee";
import LogoPicker from "./LogoPicker";
import {
  addTables, confirmInfo, deleteCategory, deleteItem, deleteTable, renameTable, saveCategory, saveItem, saveMenuLogo, saveMenuSettings, setAvailable, uploadMenu,
} from "./actions";
import { AvailToggle, ConfirmButton, CopyLink, MenuSearch } from "./ui";

export const metadata = { title: "QR menu" };
type Ctx = Awaited<ReturnType<typeof requireModule>>;
type R = Record<string, string | number | boolean | null>;
type SP = { check?: string; tab?: string; edit?: string; cat?: string; table?: string };

const TABS = [["items", "Menu items"], ["tables", "Tables & QR codes"], ["bulk", "Bulk upload (Excel)"], ["settings", "Settings"]] as const;
const rs = (x: unknown) => `₹${Number(x).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Modal({ title, close, children }: { title: string; close: string; children: React.ReactNode }) {
  return (
    <div className="modal-bg">
      <div className="modal" style={{ maxWidth: 560 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <Link href={close} className="app-btn sm" aria-label="Close">✕</Link>
        </div>
        {children}
      </div>
    </div>
  );
}

export default async function QrMenu({ searchParams }: { searchParams: Promise<SP> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : "items";
  const sql = requireSql();
  const [{ biz }, cats, items, tables, [b]] = (await Promise.all([
    requireModule("qr_menu"),
    sql`SELECT id, name, sort FROM menu_categories WHERE business_id = ${id} ORDER BY sort, name`,
    sql`SELECT * FROM menu_items WHERE business_id = ${id} ORDER BY sort, name`,
    sql`SELECT id, name, to_jsonb(dining_tables)->>'link_token' AS token FROM dining_tables WHERE business_id = ${id} ORDER BY length(name), name`,
    sql`SELECT gstin, address, phone, gst_inclusive, menu_ordering, menu_show_prices, menu_footer FROM businesses WHERE id = ${id}`,
  ])) as [Ctx, R[], R[], R[], R[]];
  const origin = await siteOrigin(), base = `${origin}${menuPath(biz)}`;
  const toCheck = items.filter((i) => !i.info_checked).length;
  const onlyCheck = tab === "items" && sp.check === "1" && toCheck > 0;
  const here = `/app/qr-menu?tab=${tab}`;
  const shown = onlyCheck ? items.filter((i) => !i.info_checked) : items;

  const editItem = sp.edit === "new" ? {} as R : sp.edit ? items.find((i) => String(i.id) === sp.edit) : undefined;
  const editCat = sp.cat === "new" ? {} as R : sp.cat ? cats.find((c) => String(c.id) === sp.cat) : undefined;
  const editTable = sp.table ? tables.find((t) => String(t.id) === sp.table) : undefined;

  const groups = [
    ...cats.map((c) => ({ id: Number(c.id), name: String(c.name), items: shown.filter((i) => i.category_id === c.id) })),
    { id: 0, name: cats.length ? "Other items" : "Menu", items: shown.filter((i) => !i.category_id || !cats.some((c) => c.id === i.category_id)) },
  ].filter((g) => (g.id && !onlyCheck) || g.items.length);
  const soldOut = items.filter((i) => !i.available).length;

  let tab2: React.ReactNode = null;
  if (tab === "items") {
    tab2 = (
      <>
        <div className="qm-bar">
          <MenuSearch />
          <Link className="app-btn sm" href={`${here}&cat=new`}>＋ Category</Link>
          <span className="muted" style={{ marginLeft: "auto" }}>{items.length} item{items.length === 1 ? "" : "s"} · {soldOut} sold out</span>
        </div>
        {toCheck > 0 && (
          <div className="app-card" style={{ marginBottom: 16 }}>
            <p style={{ margin: "0 0 10px" }}><b>{toCheck} dish{toCheck === 1 ? " has" : "es have"} suggested details to check.</b> They were written from the dish names. Make sure the ingredients, spice level and Jain tag match your kitchen. Click Edit to correct a dish, or Looks right to accept it.</p>
            <div className="btn-row" style={{ gap: 10 }}>
              <Link className="app-btn sm" href={onlyCheck ? here : `${here}&check=1`}>{onlyCheck ? "Show all dishes" : "Show only these"}</Link>
              <form action={confirmInfo}><ConfirmButton label="Accept all" confirmLabel="Click again: all details are correct" /></form>
            </div>
          </div>
        )}
        {items.length === 0 && cats.length === 0 && (
          <div className="app-card"><p className="muted" style={{ margin: 0 }}>Your menu is empty. Click <b>＋ Add item</b>, or upload your whole menu from Excel in the <Link className="u" href="/app/qr-menu?tab=bulk">Bulk upload</Link> tab.</p></div>
        )}
        {groups.map((g) => (
          <section key={g.id} className="app-card qm-cat" data-cat={g.id}>
            <div className="qm-cat-head">
              <h2>{g.name} <span className="muted" style={{ fontSize: 14 }}>{g.items.length}</span></h2>
              {g.id ? <Link className="linkbtn" href={`${here}&cat=${g.id}`}>Edit</Link> : null}
            </div>
            {g.items.length === 0 && <p className="muted" style={{ margin: "4px 0 0" }}>No items in this category yet.</p>}
            {g.items.map((i) => (
              <div key={String(i.id)} className={`qm-row${i.available ? "" : " off"}`} data-q={`${i.name} ${i.description}`.toLowerCase()}>
                {i.image_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img className="qm-ph" src={String(i.image_url)} alt="" loading="lazy" />
                  : <span className="qm-ph">{String(i.name).slice(0, 1).toUpperCase()}</span>}
                <div className="qm-info">
                  <div><span className={`ftype ${i.veg ? "veg" : i.egg ? "egg" : "nv"}`} title={i.veg ? "Veg" : i.egg ? "Egg" : "Non-veg"} /> <b>{String(i.name)}</b>
                    {i.bestseller && <span className="qm-tag">Bestseller</span>}
                    {!i.on_menu && <span className="qm-tag mu">Billing only</span>}
                    {i.stock != null && <span className="qm-tag mu">Stock {Number(i.stock)}</span>}
                  </div>
                  {i.description && <div className="muted qm-desc">{String(i.description)}</div>}
                  {i.ingredients && <div className="muted qm-desc">Ingredients: {String(i.ingredients)}</div>}
                  {(toSpice(i.spice) > 0 || toJain(i.jain) || !i.info_checked) && (
                    <div className="qm-facts">
                      {toSpice(i.spice) > 0 && <span className="qm-tag mu">{SPICE[toSpice(i.spice)]}</span>}
                      {toJain(i.jain) && <span className="qm-tag mu">{JAIN[toJain(i.jain) as keyof typeof JAIN]}</span>}
                      {!i.info_checked && <form action={confirmInfo}><input type="hidden" name="id" value={String(i.id)} /><button className="linkbtn">✓ Looks right</button></form>}
                    </div>
                  )}
                </div>
                <b className="qm-price">{rs(i.price)}</b>
                <AvailToggle id={Number(i.id)} on={!!i.available} action={setAvailable} />
                <Link className="linkbtn" href={`${here}&edit=${i.id}`}>Edit</Link>
              </div>
            ))}
          </section>
        ))}
      </>
    );
  } else if (tab === "tables") {
    const qrs = await Promise.all([{ id: "0", name: "", token: null } as R, ...tables].map(async (t) => {
      const url = `${origin}${menuPath(biz, { name: String(t.name), token: t.token })}`;
      return { id: String(t.id), name: String(t.name), url, qr: await qrDataUrl(url, 480) };
    }));
    tab2 = (
      <>
        <div className="app-card qm-addt" style={{ marginBottom: 18 }}>
          <ActionForm action={addTables} submit="Add tables" resetOnSuccess={false} busyText="Adding…">
            <div className="qm-bulk">
              <label>Name<input name="name" defaultValue="Table" maxLength={24} /></label>
              <label>From<input name="from" type="number" min={0} defaultValue={tables.length + 1} /></label>
              <label>To<input name="to" type="number" min={0} defaultValue={tables.length + 10} /></label>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Creates “Table 1”, “Table 2”… Use any name: “Garden 1”, “AC hall 3”, “Room 204”. Leave From empty to add one table with just that name.</p>
          </ActionForm>
          <p style={{ margin: "12px 0 0" }}><Link className="app-btn" href="/app/qr-menu/print" target="_blank">🖨 Print all QR codes</Link> <Link className="app-btn" href="/app/qr-standee">🎨 Design standee</Link></p>
        </div>
        <div className="qm-qrs">
          {qrs.map((t) => (
            <div key={t.id} className="app-card qm-qr">
              <b>{t.name || "Counter / takeaway"}</b>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.qr} alt={`QR for ${t.name || "counter"}`} />
              {!t.name && <p className="muted" style={{ margin: 0, fontSize: 13 }}>No table number. Use at the counter or on the door.</p>}
              <span className="qm-qr-acts">
                <a className="app-btn sm" href={t.qr} download={`${(t.name || "counter").replace(/[^\w-]+/g, "-")}-qr.png`}>Download</a>
                <CopyLink url={t.url} />
                {t.id !== "0" && <Link className="linkbtn" href={`${here}&table=${t.id}`}>Edit</Link>}
              </span>
            </div>
          ))}
        </div>
      </>
    );
  } else if (tab === "bulk") {
    tab2 = (
      <div style={{ display: "grid", gap: 18 }}>
        <div className="app-card">
          <h2>Step 1 · Get the template</h2>
          <p className="muted" style={{ marginTop: 0 }}>Fill it in Excel or Google Sheets. Download your current menu to edit prices in bulk.</p>
          <div className="btn-row" style={{ gap: 10 }}>
            <a className="app-btn" href="/api/biz/menu/export?format=xlsx&template=1">Excel template (.xlsx)</a>
            <a className="app-btn" href="/api/biz/menu/export?format=csv&template=1">CSV template</a>
            <a className="app-btn" href="/api/biz/menu/export?format=xlsx">Download my current menu</a>
          </div>
        </div>
        <div className="app-card">
          <h2>Step 2 · Upload the file</h2>
          <ActionForm action={uploadMenu} submit="Upload menu" busyText="Uploading…">
            <input type="file" name="file" accept=".xlsx,.csv" required />
            <label className="check"><input type="radio" name="mode" value="merge" defaultChecked /> Add new dishes and update matching ones</label>
            <label className="check"><input type="radio" name="mode" value="replace" /> Replace my whole menu (deletes items not in the file)</label>
          </ActionForm>
        </div>
        <div className="app-card" style={{ overflowX: "auto" }}>
          <h2>File format</h2>
          <table>
            <thead><tr><th>Column</th><th>What to put</th></tr></thead>
            <tbody>
              {MENU_COLUMNS.map((c) => (
                <tr key={c}><td><b>{c}{["Category", "Item name", "Price"].includes(c) ? " *" : ""}</b></td><td>{({
                  Category: "Section of the menu, e.g. Beverages. New categories are created for you.",
                  "Item name": "Dish name. The same category + item name updates the existing dish.",
                  Price: "Number only, e.g. 120.",
                  Description: "Optional short line under the name.",
                  Type: "Veg, Non-veg or Egg. Empty means Veg.",
                  "Image link": "Optional photo link starting with https:// (e.g. from Google Drive public link or your website).",
                  Available: "Yes or No. Empty means Yes.",
                  Bestseller: "Yes or No. Shows a Bestseller tag.",
                  "Sort order": "Number. Lower comes first inside its category.",
                  "Spice level": "No, Mild, Medium or Hot. Empty means not spicy.",
                  Jain: "Yes, No or On request. Empty means guests are told to ask the staff.",
                  Ingredients: "Main ingredients, e.g. Paneer, tomato, cream, spices.",
                  "GST %": "0, 5, 12, 18 or 28. Empty means 5.",
                } as Record<string, string>)[c]}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  } else {
    const { s: brand, logo } = await loadStandee(biz.id);
    tab2 = (
      <div className="app-two">
        <div className="app-card">
          <h2>Guest menu</h2>
          <ActionForm action={saveMenuSettings} submit="Save" resetOnSuccess={false}>
            <label className="check"><input type="checkbox" name="menu_ordering" defaultChecked={!!b.menu_ordering} /> Customers can place orders from the table</label>
            <p className="muted" style={{ margin: "-4px 0 0 26px", fontSize: 13.5 }}>Turn off to use the QR as a view-only menu. The QR still shows the menu.</p>
            <label className="check"><input type="checkbox" name="menu_show_prices" defaultChecked={!!b.menu_show_prices} /> Show prices on the menu</label>
            <label>Note at the bottom of the menu<textarea name="menu_footer" rows={3} maxLength={300} defaultValue={String(b.menu_footer ?? "")} placeholder="Prices include GST. Please inform us of any allergies." /></label>
            <h2 style={{ marginTop: 10 }}>Bill details</h2>
            <label>Menu prices<select name="gst_inclusive" defaultValue={b.gst_inclusive ? "inclusive" : "exclusive"}>
              <option value="inclusive">Include GST (GST shown inside the total)</option>
              <option value="exclusive">Exclude GST (GST added on top)</option>
            </select></label>
            <label>GSTIN (optional)<input name="gstin" defaultValue={String(b.gstin ?? "")} maxLength={15} style={{ textTransform: "uppercase" }} /></label>
            <label>Address on bill<input name="address" defaultValue={String(b.address ?? "")} maxLength={200} /></label>
            <label>Phone on bill<input name="phone" defaultValue={String(b.phone ?? "")} maxLength={20} /></label>
          </ActionForm>
        </div>
        <div style={{ display: "grid", gap: 18, alignContent: "start" }}>
        <div className="app-card">
          <h2>Logo on the menu</h2>
          <ActionForm action={saveMenuLogo} submit="Save logo" resetOnSuccess={false}>
            <LogoPicker initialLogo={logo} initialPlate={brand.plate} show={brand.menu_logo} name={biz.name} bg={brand.primary} ink={inkOn(brand.primary)} />
          </ActionForm>
        </div>
        <div className="app-card">
          <h2>Your menu link</h2>
          <p className="muted" style={{ marginTop: 0 }}>Share this on WhatsApp, Instagram or Google. Table QR codes add the table number to it.</p>
          <p style={{ wordBreak: "break-all" }}><a className="u" href={base} target="_blank" rel="noopener">{base}</a></p>
          <CopyLink url={base} />
        </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="app-top">
        <div><h1>QR menu</h1><p className="muted" style={{ margin: 0, maxWidth: 560 }}>Your menu with photos. Each table gets its own QR code; customers scan it, browse and order, and the order appears on the Orders screen.</p></div>
        <div style={{ display: "flex", gap: 10 }}>
          <a className="app-btn" href={base} target="_blank" rel="noopener">Open menu</a>
          <Link className="app-btn pri" href="/app/qr-menu?tab=items&edit=new">＋ Add item</Link>
        </div>
      </div>
      <nav className="qm-tabs">
        {TABS.map(([k, label]) => <Link key={k} href={`/app/qr-menu?tab=${k}`} className={tab === k ? "on" : ""}>{label}</Link>)}
      </nav>
      {tab2}

      {editItem && (
        <Modal title={editItem.id ? `Edit ${editItem.name}` : "Add an item"} close={here}>
          <ActionForm action={saveItem} submit={editItem.id ? "Save changes" : "Add item"} resetOnSuccess={false}>
            {editItem.id && <input type="hidden" name="id" value={String(editItem.id)} />}
            <label>Name<input name="name" required maxLength={120} defaultValue={String(editItem.name ?? "")} placeholder="Masala chai" autoFocus /></label>
            <label>Description<input name="description" maxLength={300} defaultValue={String(editItem.description ?? "")} placeholder="What it is and how it tastes" /></label>
            <label>Ingredients<textarea name="ingredients" rows={2} maxLength={400} defaultValue={String(editItem.ingredients ?? "")} placeholder="Paneer, tomato, cream, spices" /></label>
            <div className="row">
              <label>Spice level<select name="spice" defaultValue={String(toSpice(editItem.spice))}>{SPICE.map((t, n) => <option key={t} value={n}>{t}</option>)}</select></label>
              <label>Jain (no onion or garlic)<select name="jain" defaultValue={toJain(editItem.jain)}>
                <option value="">Not set (guests ask the staff)</option><option value="yes">Yes</option><option value="option">On request</option><option value="no">No</option>
              </select></label>
            </div>
            <div className="row">
              <label>Category<select name="category_id" defaultValue={String(editItem.category_id ?? "")}><option value="">No category</option>{cats.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
              <label>Price ₹<input name="price" type="number" min={0} step="0.01" required defaultValue={editItem.id ? Number(editItem.price) : ""} /></label>
            </div>
            <div className="row">
              <label>Type<select name="type" defaultValue={!editItem.id || editItem.veg ? "veg" : editItem.egg ? "egg" : "nonveg"}>
                <option value="veg">Veg</option><option value="nonveg">Non-veg</option><option value="egg">Egg</option>
              </select></label>
              <label>GST %<input name="gst_rate" type="number" min={0} max={28} step="0.01" defaultValue={editItem.id ? Number(editItem.gst_rate) : 5} /></label>
            </div>
            <label>Photo link (optional)<input name="image_url" type="url" maxLength={500} defaultValue={String(editItem.image_url ?? "")} placeholder="https://…" /></label>
            <div className="row">
              <label>Stock (empty = don&apos;t track)<input name="stock" type="number" min={0} defaultValue={editItem.stock == null ? "" : Number(editItem.stock)} /></label>
              <label>Sort order<input name="sort" type="number" defaultValue={Number(editItem.sort ?? 0)} /></label>
            </div>
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
              <label className="check"><input type="checkbox" name="available" defaultChecked={editItem.id ? !!editItem.available : true} /> Available</label>
              <label className="check"><input type="checkbox" name="bestseller" defaultChecked={!!editItem.bestseller} /> Bestseller</label>
              <label className="check"><input type="checkbox" name="on_menu" defaultChecked={editItem.id ? !!editItem.on_menu : true} /> Show on QR menu</label>
            </div>
          </ActionForm>
          {editItem.id && (
            <form action={deleteItem} style={{ marginTop: 12 }}>
              <input type="hidden" name="id" value={String(editItem.id)} />
              <ConfirmButton label="Delete item" confirmLabel="Click again to delete" />
            </form>
          )}
        </Modal>
      )}
      {editCat && (
        <Modal title={editCat.id ? `Edit ${editCat.name}` : "New category"} close={here}>
          <ActionForm action={saveCategory} submit={editCat.id ? "Save" : "Add category"} resetOnSuccess={false}>
            {editCat.id && <input type="hidden" name="id" value={String(editCat.id)} />}
            <label>Name<input name="name" required maxLength={60} defaultValue={String(editCat.name ?? "")} placeholder="Beverages" autoFocus /></label>
            {editCat.id && <label>Position (lower comes first)<input name="sort" type="number" defaultValue={Number(editCat.sort ?? 0)} /></label>}
          </ActionForm>
          {editCat.id && (
            <form action={deleteCategory} style={{ marginTop: 12 }}>
              <input type="hidden" name="id" value={String(editCat.id)} />
              <ConfirmButton label="Delete category" confirmLabel="Click again: items move to Other items" />
            </form>
          )}
        </Modal>
      )}
      {editTable && (
        <Modal title={`Edit ${editTable.name}`} close={here}>
          <ActionForm action={renameTable} submit="Save" resetOnSuccess={false}>
            <input type="hidden" name="id" value={String(editTable.id)} />
            <label>Table name<input name="name" required maxLength={30} defaultValue={String(editTable.name)} autoFocus /></label>
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Renaming changes the QR code. Print the new one for this table.</p>
          </ActionForm>
          <form action={deleteTable} style={{ marginTop: 12 }}>
            <input type="hidden" name="id" value={String(editTable.id)} />
            <ConfirmButton label="Delete table" confirmLabel="Click again to delete" />
          </form>
        </Modal>
      )}
    </>
  );
}
