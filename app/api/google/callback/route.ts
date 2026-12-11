import { publicUrl, publicOrigin } from "@/lib/site";
import { NextResponse } from "next/server";
import { apiBusiness } from "@/lib/biz";
import { requireSql } from "@/lib/db";
import { exchangeCode, gbpConfigured } from "@/lib/gbp";
import { verify } from "@/lib/session";

// Google sends the owner back here. The signed state must match the signed-in business.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const back = (msg: string) => NextResponse.redirect(publicUrl(`/app/google-reply?g=${msg}`, req));
  const ctx = await apiBusiness("google");
  if (!ctx) return NextResponse.redirect(publicUrl("/login", req));
  if (!gbpConfigured()) return back("off");
  if (u.searchParams.get("error")) return back("denied");
  const st = await verify<{ b: number; u: number }>(u.searchParams.get("state") || "");
  if (!st || st.b !== ctx.biz.id || st.u !== ctx.me.id) return back("expired");
  try {
    const t = await exchangeCode(u.searchParams.get("code") || "", publicOrigin(req));
    if (!t.refresh_token) return back("norefresh");
    const sql = requireSql();
    await sql`INSERT INTO google_settings (business_id) VALUES (${ctx.biz.id}) ON CONFLICT DO NOTHING`;
    await sql`UPDATE google_settings SET refresh_token = ${t.refresh_token}, account_name = '', location_name = '', location_title = '', last_error = ''
              WHERE business_id = ${ctx.biz.id}`;
    return back("connected");
  } catch (e) {
    console.error("[google callback]", (e as Error).message);
    return back("failed");
  }
}
