import { requireSql } from "@/lib/db";
import { todayIST } from "@/lib/biz";
import { dueState, isCycle, planPrice } from "@/lib/subscriptions";
import type { Perms, TeamMe } from "@/lib/team";

/** "Own only" access to payments = businesses you manage or sold. */
export const paymentsOwnOnly = (perms: Perms) => perms.payments === "own";

export async function canTouchPayments(me: TeamMe, perms: Perms, bid: number) {
  if (!paymentsOwnOnly(perms)) return true;
  const [r] = await requireSql()`SELECT 1 FROM businesses WHERE id = ${bid} AND (account_manager_id = ${me.id ?? -1} OR sold_by = ${me.id ?? -1})`;
  return !!r;
}

/** Billing cycle the business asked for at signup ("… plan · yearly …" in team notes), else monthly. */
export const askedCycle = (notes: unknown) => (/plan · (monthly|yearly)/.exec(String(notes ?? ""))?.[1] ?? "monthly");
export const askedPromo = (notes: unknown) => /promo (\S+)/.exec(String(notes ?? ""))?.[1] ?? "";

export type BillRow = {
  id: number; name: string; city: string; status: string; trial: string | null; plan_id: number | null; plan_name: string | null;
  cycle: string; price: number; paid_until: string | null; am_id: number | null; am_name: string | null; sold_by: number | null;
  last_paid: string | null; promo: string; source: string;
  due: ReturnType<typeof dueState>;
};

export async function billingRows(me: TeamMe, perms: Perms): Promise<BillRow[]> {
  const own = paymentsOwnOnly(perms);
  const rows = (await requireSql()`
    SELECT b.id, b.name, b.city, b.status, b.trial_ends_on::text AS trial, b.plan_id, b.team_notes, b.account_manager_id AS am_id, b.sold_by,
           p.name AS plan_name, p.price_monthly, p.price_yearly, s.cycle, s.price, s.period_end::text AS paid_until, am.name AS am_name,
           (SELECT max(paid_on)::text FROM payments x WHERE x.business_id = b.id AND x.status = 'recorded') AS last_paid,
           (SELECT l.source FROM leads l WHERE l.id = b.lead_id) AS source
    FROM businesses b
    LEFT JOIN subscriptions s ON s.business_id = b.id
    LEFT JOIN plans p ON p.id = b.plan_id
    LEFT JOIN users am ON am.id = b.account_manager_id
    WHERE ${!own} OR b.account_manager_id = ${me.id ?? -1} OR b.sold_by = ${me.id ?? -1}
    ORDER BY b.name`) as Record<string, unknown>[];
  const today = todayIST();
  return rows.map((r) => {
    const cycle = r.cycle ? String(r.cycle) : askedCycle(r.team_notes);
    return {
      id: Number(r.id), name: String(r.name), city: String(r.city || ""), status: String(r.status), trial: (r.trial as string) || null,
      plan_id: r.plan_id == null ? null : Number(r.plan_id), plan_name: (r.plan_name as string) || null,
      cycle: isCycle(cycle) ? cycle : "monthly",
      price: r.price != null ? Number(r.price) : planPrice(r, cycle),
      paid_until: (r.paid_until as string) || null, am_id: r.am_id == null ? null : Number(r.am_id), am_name: (r.am_name as string) || null,
      sold_by: r.sold_by == null ? null : Number(r.sold_by), last_paid: (r.last_paid as string) || null,
      promo: askedPromo(r.team_notes), source: String(r.source || ""),
      due: dueState(String(r.status), (r.trial as string) || null, (r.paid_until as string) || null, today),
    };
  });
}
