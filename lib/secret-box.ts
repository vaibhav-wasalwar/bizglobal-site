import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Encrypts small secrets (staff bank account numbers) before they are stored.
// The key comes from STAFF_DATA_KEY, or SESSION_SECRET when that is not set. Changing the key makes saved values unreadable.
function key() {
  const k = process.env.STAFF_DATA_KEY || process.env.SESSION_SECRET;
  if (!k) throw new Error("STAFF_DATA_KEY or SESSION_SECRET is not set");
  return createHash("sha256").update(`staff-data:${k}`).digest();
}

export function seal(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

/** The original text, or "" when it can't be read (empty, changed, or a different key). */
export function unseal(box: string) {
  try {
    const [iv, tag, data] = box.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch { return ""; }
}
