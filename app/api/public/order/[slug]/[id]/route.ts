import { NextResponse } from "next/server";
import { requireSql } from "@/lib/db";
import { openLink } from "@/lib/public-link";
import { fail } from "@/lib/api";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const link = await openLink(slug);
  if (!link) return fail("Order not found.", 404);
  const sql = requireSql();
  const [o] = await sql`SELECT o.id, o.status, o.total FROM orders o
                        WHERE o.business_id = ${link.bizId} AND o.id = ${Number(id)} AND o.source = 'qr'`;
  return o ? NextResponse.json(o) : fail("Order not found.", 404);
}
