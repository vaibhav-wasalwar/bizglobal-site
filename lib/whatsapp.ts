// ─────────────────────────────────────────────────────────────
// WhatsApp sending. NOT CONNECTED YET.
// To go live, sign up with a WhatsApp Business API provider (Meta Cloud API,
// Gupshup, Interakt, AiSensy, Twilio…), get an approved "authentication"
// template, and fill in sendWhatsAppOtp() below using their API.
// Until then, codes are printed in the server terminal, and in development
// they are also shown on the login screen so you can test.
// ─────────────────────────────────────────────────────────────

export const whatsappConfigured = () => !!process.env.WHATSAPP_API_TOKEN;

export async function sendWhatsAppOtp(phone: string, code: string): Promise<void> {
  if (!whatsappConfigured()) {
    console.info(`[whatsapp:stub] OTP for +${phone}: ${code}`);
    return;
  }
  // Example for Meta WhatsApp Cloud API (fill in the env vars and template name):
  const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: phone,
      type: "template",
      template: {
        name: process.env.WHATSAPP_OTP_TEMPLATE || "login_code",
        language: { code: "en" },
        components: [
          { type: "body", parameters: [{ type: "text", text: code }] },
          { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
        ],
      },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp send failed (${res.status})`);
}

// Password-reset emails are also a stub: plug in an email provider (Resend, SES, SendGrid…) here.
export async function sendResetLink(email: string, link: string): Promise<void> {
  console.info(`[email:stub] Password reset link for ${email}: ${link}`);
}

/** Show the code/link on screen when no WhatsApp provider is set up: always in development, and in production only if SHOW_TEST_CODES=1 (local testing; never set this on the live site). */
export const exposeDevSecrets = () => !whatsappConfigured() && (process.env.NODE_ENV !== "production" || process.env.SHOW_TEST_CODES === "1");

/** QR menu orders need a phone code only when a code can actually reach the guest (WhatsApp connected), or on screen while testing. */
export const orderOtpOn = () => whatsappConfigured() || exposeDevSecrets();
