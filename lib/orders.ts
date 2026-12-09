import { requireSql } from "./db";

export const ORDER_STATUSES = ["new", "preparing", "ready", "served", "cancelled"] as const;

export async function ordersWithItems(bizId: number, all = false) {
  const sql = requireSql();
  // Orders and their items in one query (one database round trip).
  const orders = await sql`
    SELECT o.*, coalesce((SELECT json_agg(json_build_object('order_id', i.order_id, 'item_id', i.item_id, 'name', i.name, 'price', i.price, 'qty', i.qty) ORDER BY i.id)
                          FROM order_items i WHERE i.order_id = o.id), '[]'::json) AS items
    FROM orders o
    WHERE o.business_id = ${bizId}
      AND (CASE WHEN ${all} THEN o.created_at > now() - interval '7 days' ELSE o.status IN ('new','preparing','ready','served') END)
    ORDER BY o.created_at DESC LIMIT 200`;
  return orders;
}

export async function createOrder(bizId: number, input: {
  items: { id?: number; name?: string; price?: number; qty?: number }[]; table?: string; name?: string; phone?: string; note?: string;
  source: "qr" | "pos"; status: "new" | "preparing"; publicOnly?: boolean;
}) {
  const sql = requireSql();
  const list = (Array.isArray(input.items) ? input.items : []).slice(0, 100);
  if (!list.length) return { error: "Your order is empty." };
  const ids = list.map((i) => Number(i.id)).filter((x) => x > 0);
  const menu = ids.length
    ? await sql`SELECT id, name, price FROM menu_items WHERE business_id = ${bizId} AND id = ANY(${ids}) AND available
                AND (${!input.publicOnly} OR on_menu)`
    : [];
  const byId = new Map(menu.map((m) => [Number(m.id), m]));
  const lines: { item_id: number | null; name: string; price: number; qty: number }[] = [];
  for (const i of list) {
    const qty = Math.min(50, Math.max(1, Math.floor(Number(i.qty) || 1)));
    if (i.id) {
      const m = byId.get(Number(i.id));
      if (!m) return { error: "Some items are no longer available. Please refresh the menu." };
      lines.push({ item_id: Number(m.id), name: String(m.name), price: Number(m.price), qty });
    } else if (!input.publicOnly && i.name) {
      lines.push({ item_id: null, name: String(i.name).slice(0, 120), price: Math.max(0, Number(i.price) || 0), qty });
    }
  }
  if (!lines.length) return { error: "Your order is empty." };
  const total = Math.round(lines.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100;
  const [o] = await sql`INSERT INTO orders (business_id, table_name, customer_name, phone, note, source, status, total)
    VALUES (${bizId}, ${String(input.table || "").slice(0, 30)}, ${String(input.name || "").slice(0, 60)}, ${String(input.phone || "").replace(/\D/g, "").slice(0, 15)},
            ${String(input.note || "").slice(0, 300)}, ${input.source}, ${input.status}, ${total}) RETURNING id`;
  await sql`INSERT INTO order_items (order_id, item_id, name, price, qty)
            SELECT ${o.id}, x.item_id, x.name, x.price, x.qty FROM jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) AS x(item_id bigint, name text, price numeric, qty int)`;
  return { order_id: Number(o.id), total };
}
