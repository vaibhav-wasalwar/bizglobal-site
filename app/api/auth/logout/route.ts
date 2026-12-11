import { publicUrl } from "@/lib/site";
import { NextResponse } from "next/server";
import { USER_COOKIE } from "@/lib/users";

export async function POST(req: Request) {
  const res = NextResponse.redirect(publicUrl("/login", req), 303);
  res.cookies.delete(USER_COOKIE);
  return res;
}
