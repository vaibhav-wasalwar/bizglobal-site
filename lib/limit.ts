/**
 * Simple limits on how often something may be tried (logins, codes, sign-ups).
 * Counts are kept in memory. All of /api runs on one Render server, so the count there is exact; server actions
 * run on Vercel, where each running copy counts by itself, so anything important is also counted in the database.
 */
const seen = new Map<string, number[]>();

/** Counts one try. False when `key` already had `max` tries in the last `minutes`. */
export function allow(key: string, max: number, minutes: number): boolean {
  const now = Date.now(), from = now - minutes * 60_000;
  const list = (seen.get(key) || []).filter((t) => t > from);
  if (list.length >= max) { seen.set(key, list); return false; }
  list.push(now);
  seen.set(key, list);
  if (seen.size > 20_000) for (const k of seen.keys()) { if (seen.size <= 15_000) break; seen.delete(k); } // oldest first
  return true;
}

/** Forgets the tries, e.g. after the right password. */
export const clearTries = (key: string) => { seen.delete(key); };

/** The visitor's address. Someone calling the API server directly can fake it, so never rely on it alone for a password or a code. */
export const ipOf = (h: Headers) => (h.get("x-forwarded-for") || h.get("x-real-ip") || "?").split(",")[0].trim().slice(0, 64);

export const TOO_MANY = "Too many tries. Please wait a few minutes and try again.";
