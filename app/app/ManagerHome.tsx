import Link from "next/link";
import { requireSql } from "@/lib/db";
import { todayIST, type FullBusiness } from "@/lib/biz";
import { canEdit, canOpen, type AccessKey } from "@/lib/access";
import { inventoryAlerts } from "@/lib/inventory";
import { waitingCount } from "@/lib/portal";
import { showQty } from "@/lib/stock-units";
import { moduleLabel } from "@/lib/modules";
import type { User } from "@/lib/users";

type R = Record<string, string | number | null>;
type Stat = { k: string; v: string; s: string; href: string };
const STEP: Record<string, [string, string]> = { new: ["New", "o"], preparing: ["Preparing", "b"], ready: ["Ready", "g"] };
const where = (t: string) => (!t ? "Counter" : /^\d+$/.test(t) ? `Table ${t}` : t);

/** The store manager's dashboard: what is happening now, without sales totals. Shows only the modules they can open. */
export default async function ManagerHome({ me, biz, off }: { me: User; biz: FullBusiness; off?: string }) {
  const id = biz.id, today = todayIST(), sql = requireSql();
  const open = (k: AccessKey) => canOpen(me, biz.off_modules, k), edit = (k: AccessKey) => canEdit(me, biz.off_modules, k);
  const orders = open("orders") || open("pos");
  const [live, [t], [s], inv, requests, lows, due] = await Promise.all([
    orders ? sql`SELECT o.id, o.table_name, o.status, (SELECT coalesce(sum(qty), 0) FROM order_items i WHERE i.order_id = o.id)::int AS items
      FROM orders o WHERE o.business_id = ${id} AND o.status IN ('new', 'preparing', 'ready') AND o.created_at > now() - interval '18 hours' ORDER BY o.created_at DESC LIMIT 6` : [],
    orders ? sql`SELECT count(*)::int AS all, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM orders o WHERE o.business_id = ${id} AND o.table_name = d.name AND o.status IN ('new', 'preparing', 'ready', 'served')))::int AS busy
      FROM dining_tables d WHERE d.business_id = ${id}` : [{}],
    open("staff") ? sql`SELECT count(*)::int AS all, count(*) FILTER (WHERE a.status IN ('present', 'half'))::int AS here
      FROM staff s LEFT JOIN attendance a ON a.staff_id = s.id AND a.date = ${today}::date WHERE s.business_id = ${id} AND s.active` : [{}],
    open("inventory") ? inventoryAlerts(id) : null,
    open("staff") ? waitingCount(id, me.id) : 0,
    open("reviews") ? sql`SELECT id, rating, name FROM feedback WHERE business_id = ${id} AND rating <= 3 AND NOT resolved ORDER BY created_at DESC LIMIT 3` : [],
    sql`SELECT id, text FROM reminders WHERE business_id = ${id} AND NOT done AND due_on <= ${today}::date ORDER BY due_on, id LIMIT 3`,
  ]) as [R[], R[], R[], Awaited<ReturnType<typeof inventoryAlerts>>, number, R[], R[]];
  const low = inv?.low ?? [];
  const hour = new Date(Date.now() + 5.5 * 3600e3).getUTCHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const date = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

  const stats: Stat[] = [];
  if (orders) stats.push({ k: "New orders", v: String(biz.new_orders), s: "waiting to be accepted", href: open("orders") ? "/app/orders" : "/app/pos" },
    { k: "Tables in use", v: `${t.busy} of ${t.all}`, s: "not billed yet", href: open("pos") ? "/app/pos" : "/app/orders" });
  if (open("staff")) stats.push({ k: "Staff present", v: `${s.here} of ${s.all}`, s: "marked today", href: "/app/staff" });
  if (open("inventory")) stats.push({ k: "Low stock items", v: String(low.length), s: low.length ? "time to buy more" : "all good", href: "/app/inventory" });
  const todo = [
    ...(requests ? [{ key: "req", text: requests === 1 ? "1 staff request is waiting" : `${requests} staff requests are waiting`, tag: "Requests", href: "/app/requests" }] : []),
    ...lows.map((f) => ({ key: `f${f.id}`, text: `${f.rating} star feedback from ${f.name || "a customer"}`, tag: "Reviews & feedback", href: "/app/reviews" })),
    ...due.map((r) => ({ key: `r${r.id}`, text: String(r.text), tag: "Reminder", href: "/app/alerts" })),
    ...low.slice(0, 4).map((i) => ({ key: `i${i.id}`, text: i.stock <= 0 ? `${i.name} is finished` : `${i.name} is running low: ${showQty(i.stock, i.unit)} left`, tag: "Inventory", href: "/app/inventory" })),
  ];
  return (
    <>
      <div className="app-top">
        <div><h1>{hello}, {(me.name || "there").split(" ")[0]}</h1><p className="muted" style={{ margin: 0 }}>{biz.name} · {date}</p></div>
        <div className="btn-row" style={{ gap: 10 }}>
          {edit("staff") && <Link className="app-btn" href="/app/staff">+ Add staff</Link>}
          {edit("pos") && <Link className="app-btn pri" href="/app/pos">New bill</Link>}
        </div>
      </div>
      {off && <div className="msg err" style={{ marginBottom: 16 }}>{moduleLabel(off)} is not switched on for {biz.name}.</div>}
      {stats.length > 0 && <div className="stat-grid mh-stats">{stats.map((x) => (
        <Link key={x.k} href={x.href} className="app-card stat"><div className="k">{x.k}</div><div className="v">{x.v}</div><div className="s">{x.s}</div></Link>
      ))}</div>}
      <div className="mh-two">
        {orders && <div className="app-card">
          <h2>Orders now</h2>
          {live.length === 0 ? <p className="muted" style={{ margin: 0 }}>No open orders.</p> : <ul className="mh-list">{live.map((o) => (
            <li key={String(o.id)}><div><b>{where(String(o.table_name || ""))}</b><span className="muted">Order {String(o.id)} · {String(o.items)} {Number(o.items) === 1 ? "item" : "items"}</span></div>
              <span className={`badge ${STEP[String(o.status)][1]}`}>{STEP[String(o.status)][0]}</span></li>
          ))}</ul>}
        </div>}
        <div className="app-card">
          <h2>Needs your attention</h2>
          {todo.length === 0 ? <p className="muted" style={{ margin: 0 }}>All clear.</p> : <ul className="mh-list">{todo.map((x) => (
            <li key={x.key}><div><b>{x.text}</b><span className="muted">{x.tag}</span></div><Link className="app-btn sm" href={x.href}>Open</Link></li>
          ))}</ul>}
        </div>
      </div>
    </>
  );
}
