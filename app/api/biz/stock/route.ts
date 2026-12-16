import { apiBusiness, todayIST } from "@/lib/biz";
import { fail } from "@/lib/api";
import { csv } from "@/lib/csv";
import { itemExtras, listItems } from "@/lib/inventory";
import { UNITS } from "@/lib/stock-units";

// The item list as a spreadsheet (Export on the Inventory page).
export async function GET() {
  const ctx = await apiBusiness("inventory");
  if (!ctx) return fail("Please sign in again.", 401);
  const [items, extra] = await Promise.all([listItems(ctx.biz.id), itemExtras(ctx.biz.id)]);
  return csv(`stock-${todayIST()}.csv`, [["code", "item", "group", "on_hand", "unit", "low_stock_below", "last_purchase", "stock_value"],
    ...items.map((i) => { const u = UNITS[i.unit]; return [i.code, i.name, i.group, i.started ? i.stock / u.bigSize : "", u.big, i.low ? i.low / u.bigSize : "", extra.get(i.id)?.bought ?? "", i.value.toFixed(2)]; })]);
}
