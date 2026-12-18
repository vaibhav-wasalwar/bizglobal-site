import { requireSql } from "./db";
import { randomDigits, sha256 } from "./password";

const TTL_MIN = 10;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 30;
const MAX_PER_HOUR = 6;

export async function createOtp(phone: string, kind: string): Promise<{ code?: string; error?: string }> {
  const sql = requireSql();
  const [recent] = await sql`
    SELECT count(*)::int AS n,
           coalesce(extract(epoch FROM now() - max(created_at)), 99999)::int AS since
    FROM otp_codes WHERE phone = ${phone} AND kind = ${kind} AND created_at > now() - interval '1 hour'`;
  if (recent.n >= MAX_PER_HOUR) return { error: "Too many codes requested. Please try again in an hour." };
  if (recent.since < RESEND_SECONDS) return { error: `Please wait ${RESEND_SECONDS - recent.since}s before asking for a new code.` };
  const code = randomDigits(6);
  await sql`INSERT INTO otp_codes (phone, kind, code_hash, expires_at)
            VALUES (${phone}, ${kind}, ${sha256(`${phone}:${code}`)}, now() + make_interval(mins => ${TTL_MIN}))`;
  return { code };
}

/** Checks a code. With consume=false the code stays valid, so it can be used up later with useOtp(). */
export async function checkOtp(phone: string, kind: string, code: string, consume = true): Promise<{ ok: boolean; error?: string; id?: number }> {
  const sql = requireSql();
  // The try is counted before the code is looked at, so many guesses sent at once can't get past the limit.
  const [row] = await sql`
    UPDATE otp_codes SET attempts = attempts + 1
    WHERE id = (SELECT id FROM otp_codes WHERE phone = ${phone} AND kind = ${kind} AND consumed_at IS NULL AND expires_at > now()
                ORDER BY created_at DESC LIMIT 1)
      AND attempts < ${MAX_ATTEMPTS} AND consumed_at IS NULL
    RETURNING id, code_hash`;
  if (!row) {
    const [used] = await sql`SELECT 1 FROM otp_codes WHERE phone = ${phone} AND kind = ${kind} AND consumed_at IS NULL AND expires_at > now() LIMIT 1`;
    return { ok: false, error: used ? "Too many wrong tries. Please ask for a new code." : "This code has expired. Please ask for a new one." };
  }
  if (row.code_hash !== sha256(`${phone}:${String(code).trim()}`)) return { ok: false, error: "That code is not right. Please check and try again." };
  const id = Number(row.id);
  if (consume) return (await useOtp(id)) ? { ok: true, id } : { ok: false, error: "This code was already used. Please ask for a new one." };
  await sql`UPDATE otp_codes SET attempts = attempts - 1 WHERE id = ${id}`; // a right code isn't a wrong try
  return { ok: true, id };
}

/** Uses up a checked code. False if it was already used (e.g. a double tap). */
export async function useOtp(id: number): Promise<boolean> {
  const rows = await requireSql()`UPDATE otp_codes SET consumed_at = now() WHERE id = ${id} AND consumed_at IS NULL RETURNING id`;
  return rows.length > 0;
}
