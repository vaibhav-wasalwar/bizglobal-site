// Business modules that the BizGlobal team can switch on or off for each business.
// Dashboard, Alerts, Business settings, Team & access and Activity log are always on.
export const BIZ_MODULES = [
  { key: "customers", label: "Customers & visits", paths: ["/app/customers", "/app/visit"] },
  { key: "reviews", label: "Reviews & feedback", paths: ["/app/reviews"] },
  { key: "pos", label: "POS & billing", paths: ["/app/pos", "/app/sales"] },
  { key: "orders", label: "Orders / KOT", paths: ["/app/orders"] },
  { key: "qr_menu", label: "QR menu", paths: ["/app/qr-menu"] },
  { key: "inventory", label: "Inventory", paths: ["/app/inventory"] },
  { key: "staff", label: "Staff & attendance", paths: ["/app/staff", "/app/requests", "/app/transfer"] },
  { key: "salary", label: "Salary", paths: ["/app/salary"] },
  { key: "offers", label: "Offers & coupons", paths: ["/app/offers"] },
  { key: "loyalty", label: "Loyalty card", paths: ["/app/loyalty"] },
  { key: "whatsapp", label: "WhatsApp", paths: ["/app/whatsapp"] },
  { key: "google", label: "Google auto-reply", paths: ["/app/google-reply"] },
  { key: "seo", label: "Keywords & SEO", paths: ["/app/seo"] },
  { key: "accounts", label: "Accounts & GST", paths: ["/app/accounts"] },
] as const;
export type BizModule = (typeof BIZ_MODULES)[number]["key"];
export const isBizModule = (k: unknown): k is BizModule => BIZ_MODULES.some((m) => m.key === k);
export const moduleLabel = (k: string) => BIZ_MODULES.find((m) => m.key === k)?.label ?? k;

// Quick presets on the team's module screen (a starting point; any switch can still be changed by hand).
export const TEMPLATES: { key: string; label: string; modules: BizModule[] }[] = [
  { key: "basic", label: "Basic", modules: ["customers", "reviews", "pos", "orders", "qr_menu", "offers", "loyalty"] },
  { key: "growth", label: "Growth", modules: ["customers", "reviews", "pos", "orders", "qr_menu", "offers", "loyalty", "staff", "salary", "whatsapp", "seo"] },
  { key: "pro", label: "Pro (all)", modules: BIZ_MODULES.map((m) => m.key) },
];

/** The module a /app path belongs to, if it can be switched off. */
export const moduleForPath = (path: string) => BIZ_MODULES.find((m) => m.paths.some((p) => path === p || path.startsWith(p + "/")))?.key;

export const isOn = (off: string[] | null | undefined, key: BizModule) => !(off ?? []).includes(key);
