import { requireSql } from "./db";
import { normalizeStandee, type StandeeSettings } from "./standee";

/** Same statement as in db/schema.sql, so saving works even before db:setup is run again. */
let ready: Promise<unknown> | null = null;
export const ensureStandeeTable = () => (ready ??= requireSql()`CREATE TABLE IF NOT EXISTS qr_standee (
  business_id bigint PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  settings    jsonb NOT NULL DEFAULT '{}'::jsonb,
  logo        text NOT NULL DEFAULT '',
  updated_at  timestamptz NOT NULL DEFAULT now()
)`.catch((e) => { ready = null; throw e; }));

/** The business's standee design and logo; defaults when nothing is saved yet (or the table isn't there yet). */
export async function loadStandee(businessId: number): Promise<{ s: StandeeSettings; logo: string; saved: boolean }> {
  try {
    const [row] = await requireSql()`SELECT settings, logo FROM qr_standee WHERE business_id = ${businessId}`;
    return { s: normalizeStandee(row?.settings), logo: String(row?.logo ?? ""), saved: !!row };
  } catch {
    return { s: normalizeStandee(null), logo: "", saved: false };
  }
}
