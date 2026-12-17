import { requireSql } from "./db";
import type { User } from "./users";
import { levelOf } from "./access";

/** Staff salaries and documents: the owner, plus store managers the owner gave Salary on Team & access. */
export const canSeePrivate = async (me: User) => levelOf(me, "salary") !== "none";
/** Changing them, paying salaries and sending staff app invites needs Full. */
export const canEditPrivate = async (me: User) => levelOf(me, "salary") === "full";

export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
export const longDay = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

/** "2 yrs 4 months" between two YYYY-MM-DD dates. */
export function timeWorked(from: string, to: string) {
  if (from > to) return "Not started yet";
  const [y1, m1, d1] = from.split("-").map(Number), [y2, m2, d2] = to.split("-").map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  const y = Math.floor(months / 12), m = months % 12;
  if (!months) return "Less than a month";
  return [y && `${y} yr${y > 1 ? "s" : ""}`, m && `${m} month${m > 1 ? "s" : ""}`].filter(Boolean).join(" ");
}

export type DocType = { id: number; name: string; required: boolean };
const STARTER_DOCS = ["Aadhaar card", "PAN card", "Passport photo", "Bank passbook or cancelled cheque"];

/** The business's document list. A business that never had a list starts with the usual four, which it can change. */
export async function docTypes(bizId: number): Promise<DocType[]> {
  const sql = requireSql();
  const load = () => sql`SELECT id, name, required, active FROM staff_doc_types WHERE business_id = ${bizId} ORDER BY id`;
  let rows = await load();
  if (!rows.length) {
    await sql`INSERT INTO staff_doc_types (business_id, name) SELECT ${bizId}, x FROM unnest(${STARTER_DOCS}::text[]) WITH ORDINALITY AS t(x, o) ORDER BY o ON CONFLICT DO NOTHING`;
    rows = await load();
  }
  return rows.filter((r) => r.active).map((r) => ({ id: Number(r.id), name: String(r.name), required: !!r.required }));
}

export const MAX_DOC_BYTES = 4 * 1024 * 1024;
export const DOC_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

/** File type from its first bytes (the name and browser-sent type can't be trusted). */
export function sniffDoc(b: Uint8Array): { mime: string; ext: string } | null {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return { mime: "image/jpeg", ext: "jpg" };
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return { mime: "image/png", ext: "png" };
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return { mime: "image/webp", ext: "webp" };
  if (at(0, 0x25, 0x50, 0x44, 0x46)) return { mime: "application/pdf", ext: "pdf" };
  return null;
}
