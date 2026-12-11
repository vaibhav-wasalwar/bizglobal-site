import { publicUrl } from "@/lib/site";
import { NextResponse } from "next/server";
import { currentUser, startUserSession, USER_COOKIE } from "@/lib/users";

// Re-signs the session cookie with the user's current business (used when it changed since sign-in).
export async function GET(req: Request) {
  const me = await currentUser();
  if (!me) {
    const res = NextResponse.redirect(publicUrl("/login", req), 303);
    res.cookies.delete(USER_COOKIE);
    return res;
  }
  await startUserSession({ id: me.id, kind: me.kind });
  return NextResponse.redirect(publicUrl(me.kind === "business" ? "/app" : "/account", req), 303);
}
