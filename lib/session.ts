// Small signed-token helper (HMAC-SHA256). Works in Node and the proxy runtime.
function secret() {
  return process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "";
}

const enc = (s: string) => Buffer.from(s).toString("base64url");
const dec = (s: string) => Buffer.from(s, "base64url").toString();

async function hmac(data: string) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Buffer.from(new Uint8Array(sig)).toString("base64url");
}

/** A short signature for one value, e.g. an order number, so a link to it can't be guessed. */
export const shortSig = async (data: string) => (await hmac(`sig:${data}`)).slice(0, 24);

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function sign(payload: Record<string, unknown>, maxAgeSec: number) {
  const body = enc(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + maxAgeSec }));
  return `${body}.${await hmac(body)}`;
}

export async function verify<T = Record<string, unknown>>(token: string | undefined): Promise<(T & { exp: number }) | null> {
  if (!token || !secret()) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || !safeEqual(sig, await hmac(body))) return null;
  try {
    const data = JSON.parse(dec(body));
    if (typeof data.exp !== "number" || data.exp < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}

export const cookieOpts = (maxAge: number) => ({
  httpOnly: true, sameSite: "lax" as const, path: "/", maxAge,
  secure: process.env.NODE_ENV === "production",
});
