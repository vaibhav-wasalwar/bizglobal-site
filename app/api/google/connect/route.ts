import { NextResponse } from "next/server";
import { apiBusiness } from "@/lib/biz";
import { authUrl, gbpConfigured } from "@/lib/gbp";
import { sign } from "@/lib/session";

// Sends the owner to Google to allow BizGlobal to read reviews and post replies.
export async function GET(req: Request) {
  const ctx = await apiBusiness();
  const origin = new URL(req.url).origin;
  if (!ctx) return NextResponse.redirect(new URL("/login", req.url));
  if (ctx.me.role !== "owner" || !gbpConfigured()) return NextResponse.redirect(new URL("/app/google-reply", req.url));
  const state = await sign({ b: ctx.biz.id, u: ctx.me.id }, 600);
  return NextResponse.redirect(authUrl(origin, state));
}
