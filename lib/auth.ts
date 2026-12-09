// Super-admin login (separate from customer/business/team accounts).
import { safeEqual, sign, verify } from "./session";

export const COOKIE = "bg_admin";
export const ADMIN_MAX_AGE = 60 * 60 * 12; // 12 hours

export async function createSession() {
  return { value: await sign({ admin: true }, ADMIN_MAX_AGE), maxAge: ADMIN_MAX_AGE };
}

export async function verifySession(value: string | undefined) {
  const data = await verify<{ admin?: boolean }>(value);
  return !!data?.admin;
}

export function checkCredentials(username: string, password: string) {
  const user = process.env.ADMIN_USERNAME || "admin";
  const pass = process.env.ADMIN_PASSWORD || "";
  if (!pass) return false;
  return safeEqual(username.trim(), user) && safeEqual(password, pass);
}
