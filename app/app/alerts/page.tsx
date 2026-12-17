import Link from "next/link";
import { requireSql } from "@/lib/db";
import { bizId, requireBusiness, todayIST } from "@/lib/biz";
import { inventoryAlerts } from "@/lib/inventory";
import { canEdit, canOpen, type AccessKey } from "@/lib/access";
import { fromNow, showQty } from "@/lib/stock-units";
import { ScreenAlerts } from "@/components/AlertPopups";
import { resolveFeedback } from "../actions";
import { addReminder, deleteReminder, toggleReminder } from "./actions";

export const metadata = { title: "Alerts" };
type R = Record<string, string | number | boolean | Date | null>;

const day = (d: unknown) => {
  const s = d instanceof Date ? d.toISOString().slice(0, 10) : String(d ?? "").slice(0, 10);
  return s ? new Date(`${s}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "";
};
const who = (c: R) => String(c.name || (c.phone ? `+${c.phone}` : "A customer"));
const wa = (p: unknown, text = "") => `https://wa.me/${p}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

type Alert = { key: string; tag: string; tone: "red" | "amber" | "blue" | "green"; title: React.ReactNode; detail?: React.ReactNode; action?: React.ReactNode };

export default async function Alerts() {
  const id = await bizId();
  const today = todayIST();
  const sql = requireSql();
  const [{ me, biz }, lows, reminders, birthdays, ready, drifting, offers, stock, inventory] = (await Promise.all([
    requireBusiness(),
    sql`SELECT id, rating, comment, name, phone, created_at FROM feedback WHERE business_id = ${id} AND rating <= 3 AND NOT resolved ORDER BY created_at DESC LIMIT 30`,
    sql`SELECT id, text, due_on, done FROM reminders WHERE business_id = ${id} AND (NOT done OR due_on >= ${today}::date - 7) ORDER BY done, due_on, id LIMIT 100`,
    sql`SELECT name, phone, birthday, (to_char(birthday, 'MM-DD') = to_char(${today}::date, 'MM-DD')) AS is_today FROM customers
        WHERE business_id = ${id} AND birthday IS NOT NULL AND (
          (to_char(${today}::date, 'MM-DD') <= to_char(${today}::date + 6, 'MM-DD')
             AND to_char(birthday, 'MM-DD') BETWEEN to_char(${today}::date, 'MM-DD') AND to_char(${today}::date + 6, 'MM-DD'))
          OR (to_char(${today}::date, 'MM-DD') > to_char(${today}::date + 6, 'MM-DD')
             AND (to_char(birthday, 'MM-DD') >= to_char(${today}::date, 'MM-DD') OR to_char(birthday, 'MM-DD') <= to_char(${today}::date + 6, 'MM-DD'))))
        ORDER BY is_today DESC, to_char(birthday, 'MM-DD') LIMIT 30`,
    sql`SELECT c.name, c.phone, c.stamps, (c.stamps >= b.stamps_needed) AS full FROM customers c JOIN businesses b ON b.id = c.business_id
        WHERE c.business_id = ${id} AND b.loyalty_active AND b.loyalty_mode = 'stamps' AND b.stamps_needed > 0 AND c.stamps >= b.stamps_needed - 1
        ORDER BY c.stamps DESC LIMIT 30`,
    sql`SELECT c.name, c.phone, max(v.created_at) AS last, count(v.id)::int AS visits FROM customers c JOIN visits v ON v.customer_id = c.id
        WHERE c.business_id = ${id} GROUP BY c.id HAVING count(v.id) >= 2 AND max(v.created_at) < now() - interval '30 days'
        ORDER BY count(v.id) DESC, max(v.created_at) DESC LIMIT 20`,
    sql`SELECT code, description, expires_on FROM coupons WHERE business_id = ${id} AND active AND expires_on BETWEEN ${today}::date AND ${today}::date + 3 ORDER BY expires_on`,
    sql`SELECT name, stock FROM menu_items WHERE business_id = ${id} AND stock IS NOT NULL AND stock <= 5 AND available ORDER BY stock, name LIMIT 20`,
    inventoryAlerts(id),
  ])) as [Awaited<ReturnType<typeof requireBusiness>>, R[], R[], R[], R[], R[], R[], R[], Awaited<ReturnType<typeof inventoryAlerts>>];
  const open = (k: AccessKey) => canOpen(me, biz.off_modules, k), edit = (k: AccessKey) => canEdit(me, biz.off_modules, k);
  const inv = open("inventory") ? inventory : null;

  const dueStr = (r: R) => (r.due_on instanceof Date ? r.due_on.toISOString().slice(0, 10) : String(r.due_on).slice(0, 10));
  const due = reminders.filter((r) => !r.done && dueStr(r) <= today);
  const alerts: Alert[] = [
    ...(open("reviews") ? lows : []).map((f): Alert => ({
      key: `f${f.id}`, tag: "Complaint", tone: "red",
      title: <>{who(f)} rated {Number(f.rating)}★</>,
      detail: String(f.comment || "No comment left."),
      action: (
        <>
          {f.phone ? <a className="linkbtn" href={wa(f.phone, `Hi ${f.name || ""}, sorry about your experience at ${biz.name}. We'd love to make it right.`)} target="_blank" rel="noopener">Call back on WhatsApp</a> : null}
          {edit("reviews") && <form action={resolveFeedback}><input type="hidden" name="id" value={String(f.id)} /><button className="app-btn sm">Mark handled</button></form>}
        </>
      ),
    })),
    ...due.map((r): Alert => ({
      key: `r${r.id}`, tag: dueStr(r) < today ? "Overdue" : "Reminder", tone: dueStr(r) < today ? "red" : "blue",
      title: String(r.text), detail: dueStr(r) < today ? `Was due ${day(r.due_on)}` : "Due today",
      action: <form action={toggleReminder}><input type="hidden" name="id" value={String(r.id)} /><button className="app-btn sm">Done</button></form>,
    })),
    ...(inv?.soon ?? []).map((b): Alert => ({
      key: `x${b.id}`, tag: "Expiring", tone: "red",
      title: <>{b.name}: {showQty(b.left, b.unit)} expires {fromNow(b.expires.getTime() - Date.now())}</>,
      detail: b.value >= 1 ? `Worth ₹${Math.round(b.value).toLocaleString("en-IN")}. Use it first.` : "Use it first.",
      action: <Link className="linkbtn" href="/app/inventory?tab=expiry">See expiry</Link>,
    })),
    ...(inv?.expired.count ? [{
      key: "expired", tag: "Expired", tone: "red" as const, title: <>Expired stock moved to wastage: {inv.expired.names}</>,
      detail: `₹${Math.round(inv.expired.value).toLocaleString("en-IN")} in the last 24 hours.`, action: <Link className="linkbtn" href="/app/inventory?tab=waste">See wastage</Link>,
    }] : []),
    ...(inv?.low ?? []).map((i): Alert => ({
      key: `i${i.id}`, tag: i.stock < 0 ? "Count needed" : i.stock === 0 ? "Out of stock" : "Low stock", tone: i.stock <= 0 ? "red" : "amber",
      title: i.stock < 0 ? <>{i.name}: more sold than the stock entered</> : i.stock === 0 ? <>{i.name} is finished</> : <>{i.name}: {showQty(i.stock, i.unit)} left</>,
      detail: i.stock > 0 ? `Your low level is ${showQty(i.low, i.unit)}.` : undefined,
      action: <Link className="linkbtn" href={`/app/inventory?tab=${i.stock < 0 ? "count" : "purchases"}`}>{i.stock < 0 ? "Count stock" : "Record purchase"}</Link>,
    })),
    ...(open("customers") ? birthdays : []).map((c): Alert => ({
      key: `b${c.phone}`, tag: "Birthday", tone: "green",
      title: <>{who(c)} {c.is_today ? "has a birthday today" : `· birthday on ${day(c.birthday)}`}</>,
      action: <a className="linkbtn" href={wa(c.phone, `Happy birthday${c.name ? ` ${c.name}` : ""}! 🎂 Wishing you a great year from all of us at ${biz.name}.`)} target="_blank" rel="noopener">Send wishes</a>,
    })),
    ...(open("offers") ? offers : []).map((o): Alert => ({
      key: `o${o.code}`, tag: "Offer ending", tone: "amber",
      title: <>Coupon {String(o.code)} ends {dueStr({ due_on: o.expires_on }) === today ? "today" : `on ${day(o.expires_on)}`}</>,
      detail: String(o.description || ""),
      action: <Link className="linkbtn" href="/app/offers">Extend or replace</Link>,
    })),
    ...(open("loyalty") ? ready : []).map((c): Alert => ({
      key: `w${c.phone}`, tag: c.full ? "Reward ready" : "Almost there", tone: "green",
      title: c.full ? <>{who(c)} has {String(c.stamps)} stamps</> : <>{who(c)} is 1 stamp from a reward</>,
      action: <a className="linkbtn" href={wa(c.phone, c.full ? `Hi${c.name ? ` ${c.name}` : ""}, your loyalty card at ${biz.name} is full! Your reward is waiting on your next visit.` : `Hi${c.name ? ` ${c.name}` : ""}, you're just 1 stamp away from your ${biz.reward_text || "reward"} at ${biz.name}! See you soon.`)} target="_blank" rel="noopener">Tell them</a>,
    })),
    ...(open("customers") ? drifting : []).map((c): Alert => ({
      key: `d${c.phone}`, tag: "Drifting away", tone: "amber",
      title: <>{who(c)} hasn&apos;t visited since {day(c.last)}</>, detail: `${c.visits} visits before that.`,
      action: <a className="linkbtn" href={wa(c.phone, `Hi${c.name ? ` ${c.name}` : ""}, we miss you at ${biz.name}! Come by this week, we'd love to see you again.`)} target="_blank" rel="noopener">Invite back</a>,
    })),
    ...(open("qr_menu") ? stock : []).map((s): Alert => ({
      key: `s${s.name}`, tag: "Low stock", tone: "amber",
      title: <>{String(s.name)}: {Number(s.stock)} left</>,
      action: <Link className="linkbtn" href="/app/qr-menu">Update stock</Link>,
    })),
  ];

  return (
    <>
      <div className="app-top"><div><h1>Alerts</h1><p className="muted" style={{ margin: 0 }}>Complaints, stock running low or expiring, birthdays, customers drifting away, offers about to end, and your own to-dos. Important ones also pop up on every page.</p></div><ScreenAlerts /></div>
      <div className="al-grid">
        <section className="app-card">
          <div className="al-head"><h2>Today&apos;s alerts</h2><span className={`al-count${alerts.length ? " on" : ""}`}>{alerts.length}</span></div>
          {alerts.length === 0 ? <p className="al-empty">Nothing needs attention.</p> : (
            <ul className="al-list">
              {alerts.map((a) => (
                <li key={a.key}>
                  <span className={`al-tag ${a.tone}`}>{a.tag}</span>
                  <div className="al-body"><b>{a.title}</b>{a.detail ? <div className="muted">{a.detail}</div> : null}</div>
                  {a.action ? <div className="al-act">{a.action}</div> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="app-card">
          <h2>My reminders</h2>
          <form action={addReminder} className="al-add">
            <input name="text" required maxLength={200} placeholder="e.g. Order festive stock" />
            <input name="due_on" type="date" defaultValue={today} required />
            <button className="app-btn pri">Add</button>
          </form>
          {reminders.length === 0 ? <p className="al-empty">No reminders.</p> : (
            <ul className="al-rem">
              {reminders.map((r) => {
                const late = !r.done && dueStr(r) < today;
                return (
                  <li key={String(r.id)} className={r.done ? "done" : ""}>
                    <form action={toggleReminder}><input type="hidden" name="id" value={String(r.id)} />
                      <button className="al-check" title={r.done ? "Mark not done" : "Mark done"} aria-label={r.done ? "Mark not done" : "Mark done"}>{r.done ? "✓" : ""}</button></form>
                    <div className="al-body"><b>{String(r.text)}</b>
                      <div className={late ? "al-late" : "muted"}>{dueStr(r) === today ? "Today" : late ? `Overdue · ${day(r.due_on)}` : day(r.due_on)}</div></div>
                    <form action={deleteReminder}><input type="hidden" name="id" value={String(r.id)} /><button className="linkbtn" title="Delete">✕</button></form>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
