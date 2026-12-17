import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import Modal from "@/components/Modal";
import { ConfirmButton } from "../qr-menu/ui";
import { deleteCoupon, saveAutoOffers, saveCoupon, toggleCoupon } from "../actions";
import { requireSql } from "@/lib/db";
import { bizId, inr, requireModule } from "@/lib/biz";
import { couponStatus, FOR_WHOM } from "@/lib/loyalty";

export const metadata = { title: "Offers & coupons" };
type R = Record<string, string | number | boolean | Date | null>;

const PRESETS: Record<string, Record<string, string | number | boolean>> = {
  welcome: { code: "WELCOME10", description: "10% off your first visit", kind: "percent", value: 10, max_discount: 150, for_whom: "first_visit", once_per_customer: true },
  birthday: { code: "BDAY20", description: "Birthday treat: 20% off in your birthday month", kind: "percent", value: 20, max_discount: 300, for_whom: "birthday", once_per_customer: true },
  winback: { code: "COMEBACK100", description: "₹100 off when you come back", kind: "flat", value: 100, min_bill: 500, once_per_customer: true },
  festival: { code: "FESTIVE15", description: "Festive offer: 15% off", kind: "percent", value: 15, max_discount: 250 },
};
const offerText = (c: R) => (c.kind === "percent" ? `${c.value}% off${Number(c.max_discount) > 0 ? ` (max ₹${c.max_discount})` : ""}` : `₹${c.value} off`);
const dateStr = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : d ? String(d).slice(0, 10) : "");

export default async function Offers({ searchParams }: { searchParams: Promise<{ edit?: string; preset?: string }> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  const sql = requireSql();
  const [{ biz }, rows, [st]] = (await Promise.all([
    requireModule("offers"),
    sql`SELECT * FROM coupons WHERE business_id = ${id} ORDER BY active DESC, created_at DESC`,
    sql`SELECT count(*) FILTER (WHERE coupon_code IS NOT NULL)::int AS used, coalesce(sum(discount) FILTER (WHERE coupon_code IS NOT NULL AND NOT reward_redeemed AND points_redeemed = 0), 0)::int AS given,
               coalesce(sum(amount) FILTER (WHERE coupon_code IS NOT NULL), 0)::int AS sales
        FROM visits WHERE business_id = ${id} AND created_at > now() - interval '30 days'`,
  ])) as [Awaited<ReturnType<typeof requireModule>>, R[], R[]];
  const live = rows.filter((c) => couponStatus(c as never).label === "Live");
  const ed = sp.edit === "new" ? { ...(PRESETS[sp.preset || ""] || {}), active: true, show_in_app: true } as R : sp.edit ? rows.find((c) => String(c.id) === sp.edit) : undefined;
  const autoPick = (name: string, cur: number | null, label: string, help: string) => (
    <label>{label}
      <select name={name} defaultValue={cur ? String(cur) : ""}>
        <option value="">None</option>
        {rows.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.code)} · {offerText(c)}</option>)}
      </select>
      <span className="muted" style={{ fontSize: 12.5, fontWeight: 400 }}>{help}</span>
    </label>
  );
  return (
    <>
      <div className="app-top">
        <div><h1>Offers &amp; coupons</h1><p className="muted" style={{ margin: 0 }}>Create codes your staff apply when logging a visit or making a bill. Customers also see them in their BizGlobal app.</p></div>
        <Link className="app-btn pri" href="/app/offers?edit=new">＋ New coupon</Link>
      </div>
      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Live coupons</div><div className="v">{live.length}</div><div className="s">of {rows.length}</div></div>
        <div className="app-card stat"><div className="k">Used · 30 days</div><div className="v">{Number(st.used)}</div></div>
        <div className="app-card stat"><div className="k">Discount given · 30 days</div><div className="v">{inr(st.given as number)}</div></div>
        <div className="app-card stat"><div className="k">Sales with coupons · 30 days</div><div className="v">{inr(st.sales as number)}</div></div>
      </div>

      <div className="app-card" style={{ overflowX: "auto", marginBottom: 18 }}>
        <h2>Your coupons ({rows.length})</h2>
        {rows.length === 0 ? (
          <p className="muted">No coupons yet. Try a welcome offer like WELCOME10 for 10% off the first visit.</p>
        ) : (
          <table>
            <thead><tr><th>Code</th><th>Offer</th><th>Who can use</th><th>Min bill</th><th>Valid till</th><th>Used</th><th>Status</th><th></th></tr></thead>
            <tbody>{rows.map((c) => {
              const s = couponStatus(c as never);
              return (
                <tr key={String(c.id)}>
                  <td><b>{String(c.code)}</b>{c.description ? <><br /><span className="muted" style={{ fontSize: 13 }}>{String(c.description)}</span></> : null}</td>
                  <td>{offerText(c)}</td>
                  <td>{FOR_WHOM[String(c.for_whom)] || "Everyone"}{c.once_per_customer ? <><br /><span className="muted" style={{ fontSize: 13 }}>once per customer</span></> : null}</td>
                  <td>{Number(c.min_bill) > 0 ? `₹${c.min_bill}` : "–"}</td>
                  <td>{c.expires_on ? (c.expires_on as Date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "No end"}</td>
                  <td>{String(c.uses)}{Number(c.max_uses) > 0 ? ` / ${c.max_uses}` : ""}</td>
                  <td><span className={`badge ${s.cls}`}>{s.label}</span></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <Link className="app-btn sm" href={`/app/offers?edit=${c.id}`}>Edit</Link>{" "}
                    <form action={toggleCoupon} style={{ display: "inline" }}><input type="hidden" name="id" value={String(c.id)} /><button className="app-btn sm">{c.active ? "Pause" : "Turn on"}</button></form>
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
        )}
      </div>

      <div className="app-two">
        <div className="app-card">
          <h2>Quick start</h2>
          <p className="muted" style={{ marginTop: 0 }}>Ready-made offers. Each one opens filled in, so you can change anything before saving.</p>
          <div className="chips">
            <Link href="/app/offers?edit=new&preset=welcome"><button>👋 Welcome · 10% first visit</button></Link>
            <Link href="/app/offers?edit=new&preset=birthday"><button>🎂 Birthday · 20% off</button></Link>
            <Link href="/app/offers?edit=new&preset=winback"><button>💌 Come back · ₹100 off</button></Link>
            <Link href="/app/offers?edit=new&preset=festival"><button>🪔 Festival · 15% off</button></Link>
          </div>
        </div>
        <div className="app-card">
          <h2>Automatic offers</h2>
          <p className="muted" style={{ marginTop: 0 }}>Pick a coupon for each automatic WhatsApp message. Its code goes into the message as {"{{2}}"} (when your template has {"{{2}}"}), and birthday coupons show in the customer&apos;s app during their birthday month.</p>
          {rows.length === 0 ? <p className="muted">Create a coupon first.</p> : (
            <ActionForm action={saveAutoOffers} submit="Save automatic offers" resetOnSuccess={false}>
              {autoPick("birthday", biz.birthday_coupon_id, "Birthday wish", "Sent on the morning of their birthday.")}
              {autoPick("winback", biz.winback_coupon_id, "We miss you", "Sent to regulars 45 days after their last visit.")}
              {autoPick("welcome", biz.welcome_coupon_id, "Thank you (after a visit)", "A reason to come back next time.")}
            </ActionForm>
          )}
          <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>Turn the messages on in <Link className="u" href="/app/whatsapp?tab=auto">WhatsApp → Automatic messages</Link>.</p>
        </div>
      </div>

      {ed && (
        <Modal title={sp.edit === "new" ? "New coupon" : `Edit ${ed.code}`} close="/app/offers">
          <ActionForm action={saveCoupon} submit="Save coupon" resetOnSuccess={false}>
            {sp.edit !== "new" && <input type="hidden" name="id" value={String(ed.id)} />}
            <div className="row">
              <label>Code<input name="code" required defaultValue={String(ed.code ?? "")} placeholder="DIWALI20" style={{ textTransform: "uppercase" }} maxLength={20} /></label>
              <label>Name (shown to customers)<input name="description" defaultValue={String(ed.description ?? "")} placeholder="20% off for Diwali" maxLength={160} /></label>
            </div>
            <div className="row">
              <label>Type<select name="kind" defaultValue={String(ed.kind ?? "percent")}><option value="percent">Percent off</option><option value="flat">Flat ₹ off</option></select></label>
              <label>Value<input name="value" type="number" min={1} required defaultValue={ed.value != null ? String(ed.value) : ""} /></label>
            </div>
            <div className="row">
              <label>Max discount ₹ (percent only)<input name="max_discount" type="number" min={0} defaultValue={Number(ed.max_discount) > 0 ? String(ed.max_discount) : ""} /></label>
              <label>Minimum bill ₹<input name="min_bill" type="number" min={0} defaultValue={Number(ed.min_bill) > 0 ? String(ed.min_bill) : ""} /></label>
            </div>
            <div className="row">
              <label>Valid till (empty = no end)<input name="expires_on" type="date" defaultValue={dateStr(ed.expires_on)} /></label>
              <label>Total uses (empty = unlimited)<input name="max_uses" type="number" min={0} defaultValue={Number(ed.max_uses) > 0 ? String(ed.max_uses) : ""} /></label>
            </div>
            <label>Who can use it<select name="for_whom" defaultValue={String(ed.for_whom ?? "everyone")}>{Object.entries(FOR_WHOM).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="check"><input type="checkbox" name="once_per_customer" defaultChecked={!!ed.once_per_customer} /> Once per customer (checked by mobile number)</label>
            <label className="check"><input type="checkbox" name="show_in_app" defaultChecked={!!ed.show_in_app} /> Show in customers&apos; app (Offers)</label>
            <label className="check"><input type="checkbox" name="active" defaultChecked={!!ed.active} /> Active</label>
          </ActionForm>
          {sp.edit !== "new" && (
            <form action={deleteCoupon} style={{ marginTop: 10 }}>
              <input type="hidden" name="id" value={String(ed.id)} />
              <ConfirmButton label="Delete coupon" confirmLabel="Sure? Delete for good" />
              <span className="muted" style={{ fontSize: 12.5, marginLeft: 8 }}>Past bills keep the code. To stop it for now, use Pause instead.</span>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
