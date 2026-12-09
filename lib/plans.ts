import { getSql } from "./db";
import { FALLBACK_ADDONS, FALLBACK_PLANS, type Addon, type Plan } from "./content";

type Data = { plans: Plan[]; addons: Addon[] };
const FALLBACK: Data = { plans: FALLBACK_PLANS, addons: FALLBACK_ADDONS };

async function query(): Promise<Data> {
  const sql = getSql()!;
  const [plans, addons] = await Promise.all([
    sql`SELECT slug, name, tagline, price_monthly, price_yearly, bought_separately, popular, includes, features
        FROM plans WHERE active ORDER BY sort, id`,
    sql`SELECT slug, icon, name, description, price_monthly
        FROM addons WHERE active ORDER BY sort, id`,
  ]);
  return {
    plans: plans.length ? (plans as Plan[]) : FALLBACK_PLANS,
    addons: addons.length ? (addons as Addon[]) : FALLBACK_ADDONS,
  };
}

/** Loads plans from Neon. Retries once (Neon may be waking up), then falls back to built-in prices. */
export async function getPlans(): Promise<Data> {
  if (!getSql()) return FALLBACK;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return await query();
    } catch (err) {
      if (attempt === 2) {
        // warn (not error) so the dev overlay doesn't pop up; the page still renders with built-in prices
        console.warn(`[plans] Neon unreachable, showing built-in prices: ${(err as Error)?.message ?? err}`);
      } else {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }
  return FALLBACK;
}
