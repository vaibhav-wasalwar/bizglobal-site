import { requireSql } from "@/lib/db";
import { webhookSignatureOk } from "@/lib/razorpay";
import { applyOnlinePayment } from "@/lib/online-pay";

// Razorpay webhook (Dashboard > Account & Settings > Webhooks). URL: <NEXT_PUBLIC_SITE_URL>/api/pay/webhook,
// events: payment.captured and order.paid, secret = RAZORPAY_WEBHOOK_SECRET.
// Activates the plan even if the owner closed the page before the browser could confirm.
type Entity = { id?: string; order_id?: string; amount?: number; status?: string; method?: string };

export async function POST(req: Request) {
  const raw = await req.text();
  if (!webhookSignatureOk(raw, req.headers.get("x-razorpay-signature") || "")) return new Response("bad signature", { status: 400 });
  try {
    const ev = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: Entity } } };
    const p = ev.payload?.payment?.entity;
    if ((ev.event === "payment.captured" || ev.event === "order.paid") && p?.id && p.order_id && p.status === "captured") {
      const [o] = await requireSql()`SELECT amount FROM razorpay_orders WHERE order_id = ${p.order_id}`;
      if (o && Number(o.amount) * 100 === p.amount) await applyOnlinePayment(p.order_id, p.id, p.method ?? "");
    }
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[razorpay webhook]", (e as Error).message);
    return new Response("error", { status: 500 }); // Razorpay retries
  }
}
