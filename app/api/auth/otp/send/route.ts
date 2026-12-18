import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { createOtp } from "@/lib/otp";
import { exposeDevSecrets, sendWhatsAppOtp } from "@/lib/whatsapp";
import { KINDS, normalizePhone, type Kind } from "@/lib/users";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

// Sends a 6-digit WhatsApp code. Customers don't need an account; business/team must already have one.
export const POST = handler(async (body, req) => {
  const kind = s(body.kind) as Kind;
  if (!KINDS.includes(kind)) return fail("Unknown account type.");
  const phone = normalizePhone(s(body.phone, 30), s(body.country, 4).replace(/\D/g, "") || "91");
  if (!phone) return fail("Please enter a valid mobile number.");
  if (!allow(`code:${ipOf(req.headers)}`, 20, 60)) return fail(TOO_MANY, 429);

  if (kind !== "customer") {
    const sql = requireSql();
    const [u] = await sql`SELECT id FROM users WHERE kind = ${kind} AND phone = ${phone} AND active LIMIT 1`;
    // Same answer either way so nobody can find out which numbers are registered.
    if (!u) return ok({ sent: true, phone });
  }
  const { code, error } = await createOtp(phone, kind);
  if (error) return fail(error, 429);
  await sendWhatsAppOtp(phone, code!);
  return ok({ sent: true, phone, ...(exposeDevSecrets() ? { devCode: code } : {}) });
});
