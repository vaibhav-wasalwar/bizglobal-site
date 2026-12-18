import { NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { phoneOk, str } from "@/lib/validate";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  if (str(body.website, 200)) return NextResponse.json({ ok: true }); // honeypot

  const name = str(body.name, 120);
  const phone = str(body.phone, 20);
  const business = str(body.business, 160);
  const message = str(body.message, 2000);
  const source = str(body.source, 40) || "website";
  if (!name) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!phoneOk(phone)) return NextResponse.json({ error: "Please enter a valid phone number." }, { status: 400 });

  if (!allow(`lead:${ipOf(req.headers)}`, 15, 60)) return NextResponse.json({ error: TOO_MANY }, { status: 429 });
  const sql = getSql();
  if (!sql) return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  try {
    await sql`INSERT INTO leads (name, phone, business, message, source) VALUES (${name}, ${phone}, ${business}, ${message}, ${source})`;
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("lead insert failed", err);
    return NextResponse.json({ error: "Could not save your request. Please try again." }, { status: 500 });
  }
}
