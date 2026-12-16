import { requireSql } from "./db";
import { sha256 } from "./password";

/** A staff app invite that still works, or null. needsOldPin: this number already has a PIN that opens a job at another business. */
export async function findInvite(token: string) {
  if (!/^[\w-]{20,60}$/.test(token)) return null;
  const [r] = await requireSql()`
    SELECT s.id, s.name, s.role, s.phone, b.name AS business,
      EXISTS (SELECT 1 FROM staff_logins l JOIN staff o ON o.login_id = l.id AND o.phone = l.phone AND o.active WHERE l.phone = s.phone AND l.pin_hash IS NOT NULL AND o.business_id <> s.business_id) AS needs_old
    FROM staff_invites i JOIN staff s ON s.id = i.staff_id JOIN businesses b ON b.id = s.business_id
    WHERE i.token_hash = ${sha256(token)} AND i.used_at IS NULL AND i.expires_at > now() AND s.active AND NOT s.app_off AND s.phone <> ''`;
  return r ? { staff_id: Number(r.id), name: String(r.name), role: String(r.role || ""), phone: String(r.phone), business: String(r.business), needsOldPin: !!r.needs_old } : null;
}
