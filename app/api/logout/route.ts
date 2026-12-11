import { publicUrl } from "@/lib/site";
import { NextResponse } from "next/server";
import { COOKIE } from "@/lib/auth";

export async function POST(req: Request) {
  const res = NextResponse.redirect(publicUrl("/admin/login", req), 303);
  res.cookies.delete(COOKIE);
  return res;
}
