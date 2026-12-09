import QRCode from "qrcode";
import { headers } from "next/headers";

/** PNG data URL for a QR code, made on our own server (nothing is sent to outside services). */
export const qrDataUrl = (text: string, size = 600) => QRCode.toDataURL(text, { width: size, margin: 1 });

/** Public address of the site. NEXT_PUBLIC_SITE_URL wins (e.g. https://bizglobal.vercel.app), else the address the page was opened on. */
export async function siteOrigin() {
  const fixed = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  if (fixed) return fixed;
  const h = await headers();
  return `${h.get("x-forwarded-proto") || "http"}://${h.get("x-forwarded-host") || h.get("host")}`;
}
