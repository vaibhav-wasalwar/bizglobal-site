import { bizId, requireModule } from "@/lib/biz";
import { ordersWithItems } from "@/lib/orders";
import Board, { type Order } from "./Board";

export const metadata = { title: "Orders" };

export default async function OrdersPage() {
  const id = await bizId();
  const [, orders] = await Promise.all([requireModule("orders"), ordersWithItems(id, true)]);
  return <Board initial={JSON.parse(JSON.stringify(orders)) as Order[]} />;
}
