import { cache } from "react";
import { cookies } from "next/headers";
import { requireSql } from "./db";
import { cookieOpts, sign, verify } from "./session";
import type { Access } from "./access";

export type Kind = "business" | "team" | "customer";
export const KINDS: Kind[] = ["business", "team", "customer"];
export const USER_COOKIE = "bg_session";
export const USER_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
export const TEAM_MAX_AGE = 60 * 60 * 12; // team sessions end after 12 hours

export type User = {
  id: number; kind: Kind; role: string; name: string; email: string | null; phone: string | null;
  business_id: number | null; business_name?: string | null;
  access?: Access; // business logins: what the owner lets this person open (lib/access.ts)
};

/** Accepts "+91 98765 43210", "9876543210" etc. Returns digits with country code, or "" if invalid. */
export function normalizePhone(input: string, country = "91") {
  let d = String(input || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10) d = country + d;
  if (d.startsWith("0") && d.length === 11) d = country + d.slice(1);
  return d.length >= 11 && d.length <= 15 ? d : "";
}

export const normalizeEmail = (e: string) => String(e || "").trim().toLowerCase();
export const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;
export const passwordProblem = (p: string) =>
  typeof p !== "string" || p.length < 8 ? "Password must be at least 8 characters." : p.length > 200 ? "Password is too long." : "";

export type Claims = { uid: number; kind: Kind; bid?: number | null; sv?: number };

/** Signs the session cookie. Business users also carry their business id, so pages can load data without waiting for a lookup. */
export async function startUserSession(user: { id: number; kind: Kind }) {
  const sql = requireSql();
  const [row] = await sql`UPDATE users SET last_login_at = now(), failed_logins = 0, locked_until = NULL WHERE id = ${user.id} RETURNING business_id, session_version`;
  const bid = user.kind === "business" && row?.business_id ? Number(row.business_id) : null;
  // Team and business logins carry their session version: switching a login off or setting a new password bumps it, which signs them out everywhere.
  const sv = user.kind !== "customer" ? Number(row?.session_version || 1) : undefined;
  const maxAge = user.kind === "team" ? TEAM_MAX_AGE : USER_MAX_AGE;
  const token = await sign({ uid: user.id, kind: user.kind, ...(bid ? { bid } : {}), ...(sv ? { sv } : {}) }, maxAge);
  (await cookies()).set(USER_COOKIE, token, cookieOpts(maxAge));
}

/** The verified session cookie (no database call). Cached for the current request. */
export const sessionClaims = cache(async (): Promise<Claims | null> =>
  verify<Claims>((await cookies()).get(USER_COOKIE)?.value));

export async function endUserSession() {
  (await cookies()).delete(USER_COOKIE);
}

/** The signed-in user (re-checked against the DB so deactivated users are logged out), or null. */
export const currentUser = cache(async (): Promise<User | null> => {
  const data = await sessionClaims();
  if (!data) return null;
  const sql = requireSql();
  const rows = await sql`
    SELECT u.id, u.kind, u.role, u.name, u.email, u.phone, u.business_id, b.name AS business_name
    FROM users u LEFT JOIN businesses b ON b.id = u.business_id
    WHERE u.id = ${data.uid} AND u.kind = ${data.kind} AND u.active
      AND (u.kind = 'customer' OR u.session_version = ${data.sv ?? 1})`;
  return (rows[0] as User) ?? null;
});
