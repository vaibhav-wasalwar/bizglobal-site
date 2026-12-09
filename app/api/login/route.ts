import { NextResponse } from "next/server";
import { checkCredentials, COOKIE, createSession } from "@/lib/auth";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!process.env.ADMIN_PASSWORD)
    return NextResponse.json({ error: "Login is not set up. Add ADMIN_PASSWORD to .env and restart the server." }, { status: 503 });
  const ok = checkCredentials(String(body.username ?? ""), String(body.password ?? ""));
  if (!ok) {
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
