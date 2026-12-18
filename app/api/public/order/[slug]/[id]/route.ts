import { NextResponse } from "next/server";
import { requireSql } from "@/lib/db";
import { openLink } from "@/lib/public-link";
import { fail } from "@/lib/api";
import { safeEqual, shortSig } from "@/lib/session";

// Only the guest who placed the order gets its key, so changing the number in the address shows nothing.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const key = new URL(req.url).searchParams.get("k") || "";
  if (!/^\d{1,15}$/.test(id) || !safeEqual(key, await shortSig(`order:${id}`))) return fail("Order not found.", 404);
  const link = await openLink(slug);
  if (!link) return fail("Order not found.", 404);
  const sql = requireSql();
  const [o] = await sql`SELECT o.id, o.status, o.total FROM orders o
                        WHERE o.business_id = ${link.bizId} AND o.id = ${Number(id)} AND o.source = 'qr'`;
  return o ? NextResponse.json(o) : fail("Order not found.", 404);
}
