import { apiBusiness } from "@/lib/biz";
import { fail } from "@/lib/api";
import { csv } from "@/lib/csv";
import { bestFirst, marginOf, profitOf, salesRange, salesReport } from "@/lib/sales";

// Dish sales for the chosen day, week or month, best sellers first.
export async function GET(req: Request) {
  const ctx = await apiBusiness("pos");
  if (!ctx) return fail("Please sign in again.", 401);
  const q = new URL(req.url).searchParams;
  const r = salesRange(q.get("by"), q.get("d"));
  const { dishes } = await salesReport(ctx.biz.id, r);
  return csv(`sales-${r.by}-${r.start}.csv`, [["dish", "category", "sold", "amount_before_discount", "cost_to_make_one", "profit", "margin_percent", "on_menu_now"],
    ...bestFirst(dishes, "qty").map((x) => [x.name, x.category, x.qty, x.amount.toFixed(2), x.cost?.toFixed(2) ?? "", profitOf(x)?.toFixed(2) ?? "", marginOf(x)?.toFixed(0) ?? "", x.onMenu ? "yes" : "no"])]);
}
