import crypto from "node:crypto";
import { requireSql } from "@/lib/db";

// Meta WhatsApp webhook: verification (GET) and delivery receipts (POST). Needs WA_VERIFY_TOKEN and WA_APP_SECRET.
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const token = process.env.WA_VERIFY_TOKEN;
  if (token && u.get("hub.mode") === "subscribe" && u.get("hub.verify_token") === token) return new Response(u.get("hub.challenge") || "");
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const secret = process.env.WA_APP_SECRET;
  const raw = await req.text();
  if (!secret) return new Response("ok");
  const sig = req.headers.get("x-hub-signature-256") || "";
  const want = "sha256=" + crypto.createHmac("sha256", secret).update(raw).digest("hex");
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return new Response("Bad signature", { status: 401 });
  try {
    const body = JSON.parse(raw);
    const sql = requireSql();
    for (const e of body.entry || []) for (const c of e.changes || []) for (const s of c.value?.statuses || []) {
      if (["sent", "delivered", "read", "failed"].includes(s.status)) await sql`UPDATE wa_messages SET status = ${s.status} WHERE meta_id = ${String(s.id)}`;
    }
  } catch (err) { console.error("[wa webhook]", (err as Error).message); }
  return new Response("ok");
}
