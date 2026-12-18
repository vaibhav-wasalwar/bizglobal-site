import { NextResponse } from "next/server";
import { adminLogin, COOKIE, createSession } from "@/lib/auth";
import { ipOf } from "@/lib/limit";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!process.env.ADMIN_PASSWORD)
    return NextResponse.json({ error: "Login is not set up. Add ADMIN_PASSWORD to .env and restart the server." }, { status: 503 });
  const r = adminLogin(String(body.username ?? ""), String(body.password ?? ""), ipOf(req.headers));
  if (r === "wait") return NextResponse.json({ error: "Too many tries. Please wait 15 minutes." }, { status: 429 });
  if (r !== "ok") {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return NextResponse.json({ error: "Wrong username or password." }, { status: 401 });
  }
  const { value, maxAge } = await createSession();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, value, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
