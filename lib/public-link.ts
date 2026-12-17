import { requireSql } from "./db";
import { tableKey } from "./guest-orders";

/**
 * Public links (/m/… and /f/…) carry a random token, so they don't show the business name, its id or the table.
 * A business and each of its tables have their own token (link_token, made by the database).
 * Older links use the readable feedback_slug plus ?t=<table name>. They keep working, because QR codes with them are already printed.
 */
const TOKEN = /^[0-9a-f]{20}$/;

export type OpenLink = {
  bizId: number;
  table: string;        // "" when the link is not for one table
  fixedTable: boolean;  // the token itself names the table, so the guest can't pick another one
  moved: string | null; // an old readable link: the token to send the visitor to
};

export async function openLink(key: string, rawTable = ""): Promise<OpenLink | null> {
  const sql = requireSql();
  if (TOKEN.test(key)) {
    const [r] = await sql`SELECT id, '' AS name FROM businesses WHERE link_token = ${key}
      UNION ALL SELECT business_id, name FROM dining_tables WHERE link_token = ${key}`;
    return r ? { bizId: Number(r.id), table: String(r.name), fixedTable: !!r.name, moved: null } : null;
  }
  // to_jsonb gives null instead of an error while a database doesn't have the column yet
  const [b] = await sql`SELECT id, to_jsonb(businesses)->>'link_token' AS token FROM businesses WHERE feedback_slug = ${key}`;
  if (!b) return null;
  const bizId = Number(b.id), table = rawTable.trim().slice(0, 30);
  let moved = b.token ? String(b.token) : null;
  if (table) {
    // "Table 5" and "5" are the same table, as in the ordering rules. An unknown name stays on the old link, so staff still see it.
    const rows = await sql`SELECT name, to_jsonb(dining_tables)->>'link_token' AS token FROM dining_tables WHERE business_id = ${bizId}`;
    const t = rows.find((x) => x.name === table) ?? rows.find((x) => tableKey(table) && tableKey(String(x.name)) === tableKey(table));
    moved = t?.token ? String(t.token) : null;
  }
  return { bizId, table, fixedTable: false, moved };
}

type BizLink = { feedback_slug: string | null; link_token?: string | null };
/** The last part of a business's public link: its token, or the old readable one until the database has tokens. */
export const bizKey = (biz: BizLink) => biz.link_token || biz.feedback_slug || "";
export const menuPath = (biz: BizLink, table?: { name: string; token?: unknown }) =>
  !table?.name ? `/m/${bizKey(biz)}` : table.token ? `/m/${table.token}` : `/m/${biz.feedback_slug}?t=${encodeURIComponent(table.name)}`;
export const feedbackPath = (biz: BizLink) => `/f/${bizKey(biz)}`;
