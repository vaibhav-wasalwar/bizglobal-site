// Plans & payments (team panel module 5). Pure helpers, safe for any page.

export const CYCLES = [["monthly", "Monthly"], ["yearly", "Yearly"]] as const;
export type Cycle = (typeof CYCLES)[number][0];
export const isCycle = (c: string): c is Cycle => CYCLES.some(([k]) => k === c);
export const cycleLabel = (c: string) => CYCLES.find(([k]) => k === c)?.[1] ?? c;

export const MODES = [["upi", "UPI"], ["cash", "Cash"], ["bank", "Bank transfer"], ["cheque", "Cheque"], ["other", "Other"]] as const;
export const isMode = (m: string) => MODES.some(([k]) => k === m);
/** "razorpay" is only set by online payments (lib/online-pay.ts), so it is not in the team's list. */
export const modeLabel = (m: string) => m === "razorpay" ? "Razorpay (online)" : MODES.find(([k]) => k === m)?.[1] ?? m;

/** Price of a plan for one billing cycle. */
export const planPrice = (p: Record<string, unknown> | null | undefined, cycle: string) =>
  p ? Number(cycle === "yearly" ? p.price_yearly : p.price_monthly) || 0 : 0;

/** "2026-12-14" + n days, as "YYYY-MM-DD". */
export function addDays(day: string, n: number) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Last day of a period that starts on `start`: one month (or year) later, minus a day. 31 Jan + 1 month ends 28/29 Feb. */
export function periodEnd(start: string, cycle: string) {
  const [y, m, d] = start.split("-").map(Number);
  const months = cycle === "yearly" ? 12 : 1;
  const ty = y + Math.floor((m - 1 + months) / 12), tm = ((m - 1 + months) % 12) + 1;
  const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  const next = `${ty}-${String(tm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
  return addDays(next, -1);
}

/**
 * Where a new payment's period starts: the day after the current paid period if the business is
 * still paid up (early renewal keeps the days it already paid for), otherwise the payment day.
 */
export function nextPeriodStart(paidOn: string, currentEnd: string | null, status: string) {
  if (status !== "trial" && currentEnd && currentEnd >= addDays(paidOn, -1)) return addDays(currentEnd, 1);
  return paidOn;
}

/** Days between two "YYYY-MM-DD" dates (b − a). */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);

/** Short date: "14 Dec" or "14 Dec 2027" when not this year. */
export function shortDay(day: string | null | undefined, thisYear = new Date().getFullYear()) {
  if (!day) return "–";
  const d = new Date(day.slice(0, 10) + "T00:00:00Z");
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC", ...(d.getUTCFullYear() !== thisYear ? { year: "numeric" } : {}) });
}

export type DueKind = "trial_over" | "trial_ending" | "overdue" | "renewal" | "trial" | "paid" | "none";
/** Where a business stands on money, from its status, trial end and paid-up date. */
export function dueState(status: string, trialEnds: string | null, paidUntil: string | null, today: string): { kind: DueKind; label: string; tone: string; days: number } {
  if (status === "trial") {
    if (!trialEnds) return { kind: "trial", label: "Trial", tone: "b", days: 99 };
    const d = daysBetween(today, trialEnds);
    if (d < 0) return { kind: "trial_over", label: `Trial over ${-d} day${d === -1 ? "" : "s"} ago`, tone: "r", days: d };
    if (d <= 3) return { kind: "trial_ending", label: d === 0 ? "Trial ends today" : `Trial ends in ${d} day${d === 1 ? "" : "s"}`, tone: "o", days: d };
    return { kind: "trial", label: "Trial", tone: "b", days: d };
  }
  if (status === "active") {
    if (!paidUntil) return { kind: "none", label: "No payment recorded", tone: "n", days: 99 };
    const d = daysBetween(today, paidUntil);
    if (d < 0) return { kind: "overdue", label: `Overdue ${-d} day${d === -1 ? "" : "s"}`, tone: "r", days: d };
    if (d <= 7) return { kind: "renewal", label: d === 0 ? "Renews today" : `Renewal in ${d} day${d === 1 ? "" : "s"}`, tone: "o", days: d };
    return { kind: "paid", label: "Paid", tone: "g", days: d };
  }
  return { kind: "none", label: status === "paused" ? "Paused" : status === "cancelled" ? "Cancelled" : status, tone: "n", days: 99 };
}
