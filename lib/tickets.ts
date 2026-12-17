// Support tickets (team panel module 5). Pure helpers, safe for any page.

export const CATEGORIES = [
  ["pos", "POS & billing"], ["orders", "Orders & KOT"], ["qr_menu", "QR menu"], ["customers", "Customers & loyalty"],
  ["whatsapp", "WhatsApp"], ["reviews", "Reviews & Google"], ["staff", "Staff & salary"], ["account", "Account & plan"],
  ["payment", "Payment"], ["howto", "How to…"], ["other", "Something else"],
] as const;
export const isCategory = (c: string) => CATEGORIES.some(([k]) => k === c);
export const categoryLabel = (c: string) => CATEGORIES.find(([k]) => k === c)?.[1] ?? c;

/** Priority and how many hours the team has to answer. */
export const PRIORITIES = [
  ["urgent", "Urgent", 4, "r"], ["normal", "Normal", 24, "n"], ["low", "Low", 72, "n"],
] as const;
export const isPriority = (p: string) => PRIORITIES.some(([k]) => k === p);
export const priorityLabel = (p: string) => PRIORITIES.find(([k]) => k === p)?.[1] ?? p;
export const priorityTone = (p: string) => PRIORITIES.find(([k]) => k === p)?.[3] ?? "n";
export const slaHours = (p: string) => PRIORITIES.find(([k]) => k === p)?.[2] ?? 24;

export const TICKET_STATUSES = [
  ["open", "Open", "b"], ["in_progress", "In progress", "o"], ["waiting", "Waiting on business", "n"], ["solved", "Solved", "g"],
] as const;
export const isTicketStatus = (s: string) => TICKET_STATUSES.some(([k]) => k === s);
export const ticketStatusLabel = (s: string) => TICKET_STATUSES.find(([k]) => k === s)?.[1] ?? s;
export const ticketStatusTone = (s: string) => TICKET_STATUSES.find(([k]) => k === s)?.[2] ?? "n";

/** What the business sees on its Help page. */
export function businessStatus(status: string, lastFrom: string) {
  if (status === "solved") return { label: "Solved", tone: "g" };
  if (lastFrom === "team") return { label: "BizGlobal replied", tone: "o" };
  return { label: status === "in_progress" ? "Being worked on" : "Sent to BizGlobal", tone: "b" };
}

/** Is the team late answering? (only while the business wrote last) */
export const replyLate = (t: Record<string, unknown>) =>
  t.status !== "solved" && t.last_from === "business" && t.reply_due_at instanceof Date && t.reply_due_at.getTime() < Date.now();

export function lateBy(due: Date) {
  const m = Math.max(1, Math.round((Date.now() - due.getTime()) / 60000));
  return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
}
export function dueIn(due: Date) {
  const m = Math.round((due.getTime() - Date.now()) / 60000);
  return m < 60 ? `${Math.max(m, 1)} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
}
