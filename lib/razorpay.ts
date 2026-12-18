import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Razorpay (online payments for BizGlobal plans). Keys come from the Razorpay dashboard:
 * Account & Settings > API keys (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) and Webhooks (RAZORPAY_WEBHOOK_SECRET).
 * Test keys start with rzp_test_, live keys with rzp_live_.
 */
const API = "https://api.razorpay.com/v1";
const keyId = () => process.env.RAZORPAY_KEY_ID?.trim() || "";
const keySecret = () => process.env.RAZORPAY_KEY_SECRET?.trim() || "";

export const razorpayReady = () => !!(keyId() && keySecret());
export const razorpayKeyId = keyId;

async function call<T>(method: "GET" | "POST", path: string, body?: Record<string, unknown>): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: "Basic " + Buffer.from(`${keyId()}:${keySecret()}`).toString("base64"),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok) throw new Error(`Razorpay ${path}: ${res.status} ${data?.error?.description ?? ""}`.trim());
  return data;
}

export type RzpOrder = { id: string; amount: number; currency: string; status: string };
export type RzpPayment = { id: string; order_id: string; amount: number; currency: string; status: string; method?: string };

/** A new order for `rupees` (whole ₹). Razorpay counts in paise. */
export const createOrder = (rupees: number, receipt: string, notes: Record<string, string>) =>
  call<RzpOrder>("POST", "/orders", { amount: Math.round(rupees * 100), currency: "INR", receipt: receipt.slice(0, 40), notes });

export const fetchPayment = (id: string) => call<RzpPayment>("GET", `/payments/${encodeURIComponent(id)}`);

/** Takes the money for a payment that is only "authorized" (when auto-capture is off in the dashboard). */
export const capturePayment = (id: string, paise: number) =>
  call<RzpPayment>("POST", `/payments/${encodeURIComponent(id)}/capture`, { amount: paise, currency: "INR" });

function sameHex(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The signature Checkout hands back after a payment: HMAC-SHA256(order_id|payment_id) with the key secret. */
export function checkoutSignatureOk(orderId: string, paymentId: string, signature: string) {
  if (!keySecret() || !signature) return false;
  return sameHex(createHmac("sha256", keySecret()).update(`${orderId}|${paymentId}`).digest("hex"), signature);
}

/** X-Razorpay-Signature on webhooks: HMAC-SHA256 of the raw body with the webhook secret. */
export function webhookSignatureOk(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret || !signature) return false;
  return sameHex(createHmac("sha256", secret).update(rawBody).digest("hex"), signature);
}
