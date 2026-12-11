import { publicUrl, publicOrigin } from "@/lib/site";
import { NextResponse } from "next/server";
import { apiBusiness } from "@/lib/biz";
import { authUrl, gbpConfigured } from "@/lib/gbp";
import { sign } from "@/lib/session";

// Sends the owner to Google to allow BizGlobal to read reviews and post replies.
export async function GET(req: Request) {
  const ctx = await apiBusiness("google");
  const origin = publicOrigin(req);
  if (!ctx) return NextResponse.redirect(publicUrl("/login", req));
  if (ctx.me.role !== "owner" || !gbpConfigured()) return NextResponse.redirect(publicUrl("/app/google-reply", req));
  const state = await sign({ b: ctx.biz.id, u: ctx.me.id }, 600);
  return NextResponse.redirect(authUrl(origin, state));
}
