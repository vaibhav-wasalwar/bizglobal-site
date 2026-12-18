import { program } from "@/lib/loyalty";
import { requireSql } from "@/lib/db";
import { bizId, requireModule, todayIST } from "@/lib/biz";
import { ordersWithItems } from "@/lib/orders";
import { levelOf } from "@/lib/access";
import { orderOtpOn } from "@/lib/whatsapp";
import Pos, { type OpenOrder } from "./Pos";

export const metadata = { title: "POS & billing" };

export default async function PosPage() {
  const id = await bizId();
  const sql = requireSql();
  const [{ me, biz }, categories, items, tables, orders] = await Promise.all([
    requireModule("pos"),
    sql`SELECT id, name FROM menu_categories WHERE business_id = ${id} ORDER BY sort, name`,
    sql`SELECT id, category_id, name, price, gst_rate, veg, available, stock FROM menu_items WHERE business_id = ${id} ORDER BY sort, name`,
    sql`SELECT name FROM dining_tables WHERE business_id = ${id} ORDER BY length(name), name`,
    ordersWithItems(id),
  ]);
  return (
    <Pos
      free={levelOf(me, "discount") === "full"} codes={orderOtpOn()}
      bizName={String(biz.name || "")}
      today={todayIST()}
      inclusive={!!biz.gst_inclusive}
      loyalty={program(biz).on ? program(biz).mode : ""}
      categories={categories.map((c) => ({ id: Number(c.id), name: String(c.name) }))}
      items={items.map((i) => ({ id: Number(i.id), category_id: i.category_id ? Number(i.category_id) : null, name: String(i.name), price: Number(i.price),
        gst_rate: Number(i.gst_rate), veg: !!i.veg, available: !!i.available, stock: i.stock == null ? null : Number(i.stock) }))}
      tables={tables.map((t) => String(t.name))}
      initialOrders={JSON.parse(JSON.stringify(orders)) as OpenOrder[]}
    />
  );
}
