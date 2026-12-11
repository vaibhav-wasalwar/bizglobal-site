import { bizId, requireBusiness } from "@/lib/biz";
import { ordersWithItems } from "@/lib/orders";
import Board, { type Order } from "./Board";

export const metadata = { title: "Orders" };

export default async function OrdersPage() {
  const id = await bizId();
  const [, orders] = await Promise.all([requireBusiness(), ordersWithItems(id, true)]);
  return <Board initial={JSON.parse(JSON.stringify(orders)) as Order[]} />;
}
