// Super-admin login (separate from customer/business/team accounts).
import { safeEqual, sign, verify } from "./session";
import { allow, clearTries } from "./limit";

export const COOKIE = "bg_admin";
export const ADMIN_MAX_AGE = 60 * 60 * 12; // 12 hours

export async function createSession() {
  return { value: await sign({ admin: true }, ADMIN_MAX_AGE), maxAge: ADMIN_MAX_AGE };
}

export async function verifySession(value: string | undefined) {
  const data = await verify<{ admin?: boolean }>(value);
  return !!data?.admin;
}

export const isAdminName = (username: string) => username.trim().toLowerCase() === (process.env.ADMIN_USERNAME || "admin").toLowerCase();

/** Checks the super admin password, with a limit per address and one for everybody together (an address can be faked). */
export function adminLogin(username: string, password: string, ip: string): "ok" | "wrong" | "wait" {
  if (!allow(`admin:${ip}`, 5, 15) || !allow("admin:all", 40, 15)) return "wait";
  if (!checkCredentials(username, password)) return "wrong";
  clearTries(`admin:${ip}`);
  return "ok";
}

export function checkCredentials(username: string, password: string) {
  const user = process.env.ADMIN_USERNAME || "admin";
  const pass = process.env.ADMIN_PASSWORD || "";
  if (!pass) return false;
  return safeEqual(username.trim(), user) && safeEqual(password, pass);
}
