import { NextResponse } from "next/server";
import { requireSql } from "@/lib/db";
import { fail } from "@/lib/api";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const sql = requireSql();
  const [o] = await sql`SELECT o.id, o.status, o.total FROM orders o JOIN businesses b ON b.id = o.business_id
                        WHERE b.feedback_slug = ${slug} AND o.id = ${Number(id)} AND o.source = 'qr'`;
  return o ? NextResponse.json(o) : fail("Order not found.", 404);
}
