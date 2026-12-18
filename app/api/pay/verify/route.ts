import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { currentUser } from "@/lib/users";
import { capturePayment, checkoutSignatureOk, fetchPayment } from "@/lib/razorpay";
import { applyOnlinePayment } from "@/lib/online-pay";

// Called by the browser right after Razorpay Checkout says "paid". Checks Razorpay's signature and the payment itself,
// then activates the plan. The webhook does the same thing in case the browser closes before this runs.
export const POST = handler(async (body) => {
  const me = await currentUser();
  if (!me || me.kind !== "business" || !me.business_id) return fail("Please sign in first.", 401);
  const orderId = s(body.razorpay_order_id, 60);
  const paymentId = s(body.razorpay_payment_id, 60);
  const signature = s(body.razorpay_signature, 200);
  if (!checkoutSignatureOk(orderId, paymentId, signature)) return fail("We could not confirm this payment. If money was taken, message us and we'll sort it out.");

  const sql = requireSql();
  const [o] = await sql`SELECT business_id, amount FROM razorpay_orders WHERE order_id = ${orderId}`;
  if (!o || Number(o.business_id) !== me.business_id) return fail("Payment not found.", 404);

  let p = await fetchPayment(paymentId);
  if (p.order_id !== orderId || p.amount !== Number(o.amount) * 100) return fail("This payment doesn't match the order. Please message us.");
  if (p.status === "authorized") p = await capturePayment(paymentId, p.amount);
  if (p.status !== "captured") return fail("The payment is not complete yet. If money was taken, it will show here in a few minutes.");

  const r = await applyOnlinePayment(orderId, paymentId, p.method ?? "");
  return ok({ receipt: r.receipt, message: r.message ?? "Payment received. Your plan is active." });
});
