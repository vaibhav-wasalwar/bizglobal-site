import { apiBusiness, todayIST } from "@/lib/biz";
import { canOpen, type AccessKey } from "@/lib/access";
import { requireSql } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { waitingCount } from "@/lib/portal";
import { inventoryAlerts, type Batch } from "@/lib/inventory";
import { fromNow, showQty } from "@/lib/stock-units";

export type Popup = { key: string; tag: string; tone: "red" | "amber" | "blue"; title: string; detail: string; href: string };

// GET: the alerts important enough to pop up on every page (components/AlertPopups.tsx). The Alerts page lists everything.
export async function GET() {
  try {
    const ctx = await apiBusiness();
    if (!ctx) return fail("Please sign in again.", 401);
    const open = (k: AccessKey) => canOpen(ctx.me, ctx.biz.off_modules, k);
    const { id } = ctx.biz, today = todayIST(), sql = requireSql();
    const [lows, due, inv, requests] = await Promise.all([
      !open("reviews") ? [] : sql`SELECT id, rating, name, comment FROM feedback WHERE business_id = ${id} AND rating <= 3 AND NOT resolved AND created_at > now() - interval '7 days' ORDER BY created_at DESC LIMIT 5`,
      sql`SELECT id, text, due_on < ${today}::date AS late FROM reminders WHERE business_id = ${id} AND NOT done AND due_on <= ${today}::date ORDER BY due_on, id LIMIT 5`,
      !open("inventory") ? null : inventoryAlerts(id),
      !open("staff") ? 0 : waitingCount(id, ctx.me.id),
    ]);
    const list: Popup[] = [];
    const soon = new Map<string, Batch[]>();
    for (const b of inv?.soon ?? []) soon.set(b.name, [...(soon.get(b.name) ?? []), b]);
    for (const [name, b] of soon) list.push({ key: `x${b.map((y) => y.id).join("-")}`, tag: "Expiring", tone: "red", href: "/app/inventory?tab=expiry",
      title: `${name}: ${showQty(b.reduce((s, y) => s + y.left, 0), b[0].unit)} expires ${fromNow(b[0].expires.getTime() - Date.now())}`, detail: "Use it first, before it goes to waste." });
    if (inv?.expired.count) list.push({ key: `gone-${inv.expired.names}`, tag: "Expired", tone: "red", href: "/app/inventory?tab=waste",
      title: `Moved to wastage: ${inv.expired.names}`, detail: `₹${Math.round(inv.expired.value).toLocaleString("en-IN")} of stock expired in the last 24 hours.` });
    for (const i of inv?.low ?? []) list.push(i.stock < 0
      ? { key: `c${i.id}`, tag: "Count needed", tone: "red", href: "/app/inventory?tab=count", title: `${i.name}: more sold than the stock entered`, detail: "Count what is on the shelf." }
      : { key: `${i.stock === 0 ? "o" : "l"}${i.id}`, tag: i.stock === 0 ? "Out of stock" : "Low stock", tone: i.stock === 0 ? "red" : "amber", href: "/app/inventory?tab=purchases",
          title: i.stock === 0 ? `${i.name} is finished` : `${i.name}: ${showQty(i.stock, i.unit)} left`, detail: "Time to buy more." });
    for (const f of lows) list.push({ key: `f${f.id}`, tag: "Complaint", tone: "red", href: "/app/alerts", title: `${f.name || "A customer"} rated ${f.rating}★`, detail: String(f.comment || "No comment left.").slice(0, 120) });
    if (requests) list.push({ key: `sr${requests}`, tag: "Staff", tone: "blue", href: "/app/requests", title: requests === 1 ? "1 staff request is waiting" : `${requests} staff requests are waiting`, detail: "Open Requests to approve or reject." });
    for (const r of due) list.push({ key: `r${r.id}`, tag: r.late ? "Overdue" : "Reminder", tone: r.late ? "red" : "blue", href: "/app/alerts", title: String(r.text), detail: r.late ? "This was due earlier." : "Due today." });
    return ok({ today, alerts: list.sort((a, b) => Number(b.tone === "red") - Number(a.tone === "red")) });
  } catch (e) {
    console.error("[api] alerts", (e as Error)?.message);
    return fail("Something went wrong. Please try again.", 500);
  }
}
