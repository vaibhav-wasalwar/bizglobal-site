// Staff portal words and small formatters, safe to use in the browser.
export const KINDS = ["leave", "half_day", "advance", "correction", "profile", "other"] as const;
export type ReqKind = (typeof KINDS)[number];
export const isKind = (k: unknown): k is ReqKind => KINDS.includes(k as ReqKind);
export const KIND: Record<ReqKind, { label: string; icon: string; tone: string; hint: string }> = {
  leave: { label: "Leave", icon: "calendar", tone: "b", hint: "One day or more" },
  half_day: { label: "Half day", icon: "half", tone: "o", hint: "First or second half" },
  advance: { label: "Salary advance", icon: "rupee", tone: "g", hint: "Money before salary day" },
  correction: { label: "Attendance correction", icon: "edit", tone: "o", hint: "A check in or out is wrong" },
  profile: { label: "Change of details", icon: "user", tone: "n", hint: "Mobile, address, bank account" },
  other: { label: "Something else", icon: "chat", tone: "n", hint: "Write to your owner" },
};
export type ReqStatus = "pending" | "approved" | "rejected" | "cancelled";
export const STATUS: Record<ReqStatus, { label: string; tone: string }> = {
  pending: { label: "Pending", tone: "" }, approved: { label: "Approved", tone: "g" }, rejected: { label: "Rejected", tone: "r" }, cancelled: { label: "Cancelled", tone: "n" },
};
export const ATT: Record<string, { label: string; tone: string }> = {
  present: { label: "Present", tone: "g" }, half: { label: "Half day", tone: "" }, leave: { label: "Leave", tone: "b" }, absent: { label: "Absent", tone: "r" },
};
export const MODES: Record<string, string> = { cash: "Cash", upi: "UPI", bank: "Bank", card: "Card" };

const utc = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...o });
/** "Sun, 20 Dec" from YYYY-MM-DD. */
export const dayName = (d: string) => utc(d, { weekday: "short", day: "numeric", month: "short" });
export const shortDay = (d: string) => utc(d, { day: "numeric", month: "short" });
export const monthName = (m: string) => utc(`${m}-01`, { month: "long", year: "numeric" });
export const monthOnly = (m: string) => utc(`${m}-01`, { month: "long" });
export const addMonth = (m: string, by: number) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + by, 1)).toISOString().slice(0, 7); };
export const addDay = (d: string, by: number) => new Date(Date.parse(`${d}T00:00:00Z`) + by * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
export const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
export const range = (a: string, b: string) => (a === b ? dayName(a) : `${dayName(a)} to ${dayName(b)}`);

const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
export const isTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
/** "9:58 am" from "09:58". */
export const clock = (t: string) => { if (!isTime(t)) return t; const [h, m] = t.split(":"); return `${Number(h) % 12 || 12}:${m} ${Number(h) < 12 ? "AM" : "PM"}`; };
/** Minutes worked. A check out earlier than the check in means the shift ended after midnight. */
export const worked = (a: string, b: string) => (isTime(a) && isTime(b) ? (mins(b) - mins(a) + 1440) % 1440 : 0);
export const hours = (min: number) => `${Math.floor(min / 60)} h ${min % 60} min`;
export const rupees = (n: number) => `${n < 0 ? "− " : ""}₹${Math.abs(n).toLocaleString("en-IN")}`;
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] ?? "").join("").toUpperCase();
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
/** "+91 98765 43210" */
export const phoneText = (p: string) => (/^91\d{10}$/.test(p) ? `+91 ${p.slice(2, 7)} ${p.slice(7)}` : p ? `+${p}` : "");
/** "14 Dec, 1:05 PM" in India time. */
export const when = (d: Date | string) => {
  const s = new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return s.replace(/\b(am|pm)\b/, (x) => x.toUpperCase());
};
/** A request in one short line: "Sun, 20 Dec · 1 day", "₹3,000", … */
export function reqLine(r: { kind: ReqKind; from: string; to: string; amount: number; details: Record<string, unknown> }) {
  if (r.kind === "leave") return `${range(r.from, r.to)} · ${days(daysBetween(r.from, r.to))}`;
  if (r.kind === "half_day") return `${dayName(r.from)} · ${r.details.half === "first" ? "first" : "second"} half`;
  if (r.kind === "advance") return rupees(r.amount);
  if (r.kind === "correction") return dayName(r.from);
  if (r.kind === "profile") return Object.keys(r.details).map((k) => ({ phone: "Mobile", address: "Address", emergency_name: "Emergency contact", emergency_phone: "Emergency number", bank: "Bank account" }[k])).filter(Boolean).join(", ") || "New details";
  return "Message";
}

/** The biggest document a staff member can send from the staff app. */
export const STAFF_DOC_MB = 5;
