import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession } from "@/lib/auth";
import { verify } from "@/lib/session";

const USER_COOKIE = "bg_session";

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;

  // Super-admin panel: separate login at /admin/login
  if (path.startsWith("/admin")) {
    if (path === "/admin/login") return NextResponse.next();
    if (await verifySession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
    const url = new URL("/admin/login", req.url);
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  // Team workspace: a team login, or the super admin's /admin login
  if (path === "/team" || path.startsWith("/team/")) {
    if (await verify(req.cookies.get(USER_COOKIE)?.value)) return NextResponse.next();
    if (await verifySession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
    return NextResponse.redirect(new URL("/login?tab=team", req.url));
  }

  // Staff app: its own login and cookie. The login, invite and "login is off" pages stay open.
  if (path === "/staff" || path.startsWith("/staff/")) {
    if (/^\/staff\/(login|invite|off)(\/|$)/.test(path)) return NextResponse.next();
    if ((await verify<{ kind?: string }>(req.cookies.get("bg_staff")?.value))?.kind === "staff") return NextResponse.next();
    return NextResponse.redirect(new URL("/staff/login", req.url));
  }

  // Signed-in area for businesses, customers and the team
  if (path.startsWith("/account") || path === "/app" || path.startsWith("/app/") || path === "/me" || path.startsWith("/me/")) {
    if (await verify(req.cookies.get(USER_COOKIE)?.value)) return NextResponse.next();
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/team", "/team/:path*", "/account/:path*", "/app", "/app/:path*", "/me", "/me/:path*", "/staff", "/staff/:path*"] };
