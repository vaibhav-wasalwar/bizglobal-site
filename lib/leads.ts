export const STAGES = [
  { key: "new", label: "New", tone: "b" },
  { key: "contacted", label: "Contacted", tone: "n" },
  { key: "demo", label: "Demo", tone: "o" },
  { key: "proposal", label: "Proposal", tone: "o" },
  { key: "won", label: "Won", tone: "g" },
  { key: "lost", label: "Lost", tone: "r" },
] as const;
export type Stage = (typeof STAGES)[number]["key"];
export const isStage = (s: unknown): s is Stage => STAGES.some((x) => x.key === s);
export const stageLabel = (s: string) => STAGES.find((x) => x.key === s)?.label ?? s;
export const stageTone = (s: string) => STAGES.find((x) => x.key === s)?.tone ?? "n";
export const OPEN_STAGES: Stage[] = ["new", "contacted", "demo", "proposal"];

export const SOURCES = [["website", "Website call-back"], ["signup", "Website signup"], ["demo", "Demo booking"], ["referral", "Referral"], ["walk_in", "Field visit"], ["call", "Phone call"], ["social", "Instagram / Facebook"], ["other", "Other"]] as const;
export const sourceLabel = (s: string) => SOURCES.find((x) => x[0] === s)?.[1] ?? s;

export const ACTIVITY_KINDS = [["note", "Note"], ["call", "Call"], ["whatsapp", "WhatsApp"], ["meeting", "Meeting / demo"]] as const;

export const LOST_REASONS = ["Too expensive", "Using another software", "Not interested now", "No response", "Business closed", "Other"];

/** Follow-up timing label: "Overdue 2 days", "Today 4:30 pm", "Tomorrow", "15 Dec". */
export function followUpLabel(d: Date | null): { text: string; late: boolean } {
  if (!d) return { text: "", late: false };
  const ist = (x: Date) => new Date(x.getTime() + 5.5 * 3600e3);
  const today = ist(new Date()).toISOString().slice(0, 10);
  const day = ist(d).toISOString().slice(0, 10);
  const diff = Math.round((Date.parse(day) - Date.parse(today)) / 86400e3);
  const time = d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
  if (diff < 0) return { text: `Overdue ${-diff} day${diff === -1 ? "" : "s"}`, late: true };
  if (diff === 0) return { text: `Today ${time}`, late: d.getTime() < Date.now() };
  if (diff === 1) return { text: `Tomorrow ${time}`, late: false };
  return { text: d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }), late: false };
}

/** <input type="datetime-local"> value in India time, and back. */
export const toLocalInput = (d: Date | null) => (d ? new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 16) : "");
export const fromLocalInput = (s: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) ? new Date(`${s}:00+05:30`) : null);
