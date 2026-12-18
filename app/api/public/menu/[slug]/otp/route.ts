import { requireSql } from "@/lib/db";
import { openLink } from "@/lib/public-link";
import { fail, handler, ok, s } from "@/lib/api";
import { blockMessage, guestState } from "@/lib/guest-orders";
import { createOtp } from "@/lib/otp";
import { exposeDevSecrets, orderOtpOn, sendWhatsAppOtp } from "@/lib/whatsapp";
import { normalizePhone } from "@/lib/users";
import { planLock } from "@/lib/plan-lock";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

// Sends the one-time code a guest types at the end to confirm a QR menu order.
export const POST = handler(async (body, req) => {
  const slug = decodeURIComponent(new URL(req.url).pathname.split("/").slice(-2)[0] || "");
  const sql = requireSql();
  const link = await openLink(slug);
  if (!link) return fail("This menu isn't available.", 404);
  const [b] = await sql`SELECT id, menu_ordering, status, trial_ends_on::text AS trial_ends_on FROM businesses WHERE id = ${link.bizId}
    AND NOT EXISTS (SELECT 1 FROM business_modules m WHERE m.business_id = businesses.id AND m.module = 'qr_menu' AND NOT m.enabled)`;
  if (!b) return fail("This menu isn't available.", 404);
  if (!b.menu_ordering || planLock(b)) return fail("Ordering from the table is turned off. Please order at the counter.", 403);
  if (!orderOtpOn()) return ok({ required: false });
  const phone = normalizePhone(s(body.phone, 30));
  if (!phone) return fail("Please enter a valid 10-digit mobile number.");
  if (!allow(`code:${ipOf(req.headers)}`, 40, 60)) return fail(TOO_MANY, 429); // one shared Wi-Fi can have many guests
  // Don't send a code for a table someone else is using. (An open order at another table is only mentioned after the code is checked.)
  const st = await guestState(Number(b.id), link.fixedTable ? link.table : s(body.table, 30), phone);
  if (st.block?.kind === "table") return fail(blockMessage(st.block, true), 409);
  const { code, error } = await createOtp(phone, "order");
  if (error) return fail(error, 429);
  await sendWhatsAppOtp(phone, code!);
  return ok({ sent: true, ...(exposeDevSecrets() ? { devCode: code } : {}) });
});
