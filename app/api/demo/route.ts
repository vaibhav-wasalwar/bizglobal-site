import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { demoOptions } from "@/lib/content";
import { phoneOk, str } from "@/lib/validate";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  if (str(body.website, 200)) return NextResponse.json({ ok: true }); // honeypot

  const d = {
    product: str(body.product, 80),
    preferred_date: str(body.preferred_date, 10),
    preferred_time: str(body.preferred_time, 5),
    business_name: str(body.business_name, 160),
    name: str(body.name, 120),
    whatsapp: str(body.whatsapp, 20),
    city: str(body.city, 80),
    format: str(body.format, 60),
  };
  if (!demoOptions.products.includes(d.product)) return bad("Please choose what you'd like to see.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.preferred_date)) return bad("Please pick a day.");
  if (!demoOptions.times.includes(d.preferred_time)) return bad("Please pick a time.");
  if (!d.business_name || !d.name) return bad("Please enter your name and business name.");
  if (!phoneOk(d.whatsapp)) return bad("Please enter a valid WhatsApp number.");
  if (!demoOptions.formats.includes(d.format)) return bad("Please choose a format.");

  if (!allow(`lead:${ipOf(req.headers)}`, 15, 60)) return NextResponse.json({ error: TOO_MANY }, { status: 429 });
  const sql = getSql();
  if (!sql) return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  try {
    const [demo] = await sql`INSERT INTO demo_requests (product, preferred_date, preferred_time, business_name, name, whatsapp, city, format)
              VALUES (${d.product}, ${d.preferred_date}, ${d.preferred_time}, ${d.business_name}, ${d.name}, ${d.whatsapp}, ${d.city}, ${d.format}) RETURNING id`;
    // Every demo booking also becomes a lead in the team panel (stage "Demo", follow-up on the booked day).
    try {
      const at = new Date(`${d.preferred_date}T${d.preferred_time}:00+05:30`);
      const [lead] = await sql`INSERT INTO leads (name, phone, business, city, source, stage, demo_id, next_follow_up, message)
        VALUES (${d.name}, ${d.whatsapp}, ${d.business_name}, ${d.city}, 'demo', 'demo', ${demo.id}, ${isNaN(at.getTime()) ? null : at},
                ${`Demo: ${d.product} · ${d.format} · ${d.preferred_date} ${d.preferred_time}`}) RETURNING id`;
      await sql`UPDATE demo_requests SET lead_id = ${lead.id} WHERE id = ${demo.id}`;
    } catch (e) {
      console.error("demo -> lead failed", e); // the booking itself is saved; don't fail the visitor
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("demo insert failed", err);
    return NextResponse.json({ error: "Could not save your booking. Please try again." }, { status: 500 });
  }
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
