/** Why a business can't use the app right now, or "" when it can. Paid plans are never locked by date: the BizGlobal team pauses those by hand. */
export type Lock = "" | "trial" | "paused" | "cancelled";
type Plan = { status?: unknown; trial_ends_on?: unknown };

const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // India time

/** The trial's last day still works. `trial_ends_on` must be "YYYY-MM-DD" text. */
export function planLock(b: Plan): Lock {
  if (b.status === "paused" || b.status === "cancelled") return b.status;
  return b.status === "trial" && b.trial_ends_on && String(b.trial_ends_on).slice(0, 10) < today() ? "trial" : "";
}

export const LOCK_TEXT: Record<Exclude<Lock, "">, string> = {
  trial: "Your free trial has ended. Contact BizGlobal to continue.",
  paused: "Your BizGlobal account is paused. Contact BizGlobal to start it again.",
  cancelled: "Your BizGlobal account is closed. Contact BizGlobal to open it again.",
};
