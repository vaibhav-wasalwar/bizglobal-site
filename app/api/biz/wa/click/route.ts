import { apiBusiness } from "@/lib/biz";
import { requireSql } from "@/lib/db";
import { fail, ok } from "@/lib/api";

// Click-to-send mode: the owner opened this customer's WhatsApp link.
export async function POST(req: Request) {
  const ctx = await apiBusiness("whatsapp");
  if (!ctx) return fail("Please sign in again.", 401);
  const { id } = (await req.json().catch(() => ({}))) as { id?: number };
  const sql = requireSql();
  const [m] = await sql`UPDATE wa_messages SET status = 'opened' WHERE id = ${Number(id)} AND business_id = ${ctx.biz.id} AND status = 'pending' RETURNING broadcast_id`;
  if (m?.broadcast_id) await sql`UPDATE broadcasts SET sent = sent + 1 WHERE id = ${m.broadcast_id}`;
  return ok();
}
