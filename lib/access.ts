// What a store manager can open in the business portal. The owner sets a level for each module on Team & access.
// No database code here, so the side menu (client) can use it too.
import { BIZ_MODULES, isOn, moduleForPath, type BizModule } from "./modules";

export type AccessKey = BizModule | "sales" | "transfer" | "discount";
export type Level = "none" | "view" | "full";
export type Access = Partial<Record<AccessKey, Level>>;
export const LEVELS: { key: Level; label: string }[] = [{ key: "none", label: "No access" }, { key: "view", label: "View only" }, { key: "full", label: "Full" }];
export const levelLabel = (l: Level) => LEVELS.find((x) => x.key === l)!.label;
export const isLevel = (v: unknown): v is Level => LEVELS.some((l) => l.key === v);

/** Extra discount, in % of the bill, a store manager can give without the "discount" access. */
export const MAX_STAFF_OFF = 10;

// The level a new store manager starts with. The same is used for anyone whose owner never changed it.
export const ACCESS: { key: AccessKey; label: string; note?: string; start: Level; onOff?: boolean }[] = [
  { key: "pos", label: "POS & billing", start: "full" },
  { key: "orders", label: "Orders", start: "full" },
  { key: "qr_menu", label: "QR menu", start: "full" },
  { key: "inventory", label: "Inventory", start: "full" },
  { key: "customers", label: "Customers", start: "full" },
  { key: "reviews", label: "Reviews & feedback", start: "full" },
  { key: "staff", label: "Staff & attendance", note: "Full also lets them add staff and answer requests", start: "full" },
  { key: "transfer", label: "Staff transfer", note: "Full lets them shift staff between all branches", start: "none" },
  { key: "discount", label: "Bigger discounts & custom items", note: `Without it: up to ${MAX_STAFF_OFF}% extra discount and no custom items in POS`, start: "none", onOff: true },
  { key: "sales", label: "Sales report", start: "none" },
  { key: "accounts", label: "Accounts & GST", start: "none" },
  { key: "salary", label: "Salary", note: "Also staff salaries, ID documents and staff app invites", start: "none" },
  { key: "offers", label: "Offers & coupons", start: "none" },
  { key: "loyalty", label: "Loyalty card", start: "none" },
  { key: "whatsapp", label: "WhatsApp", start: "none" },
  { key: "google", label: "Google auto-reply", start: "none" },
  { key: "seo", label: "Keywords & SEO", start: "none" },
];
// Pages only the owner can open, whatever the levels say.
const OWNER_ONLY: Record<string, string> = { settings: "Business settings", team: "Team & access", activity: "Activity log" };

export const isAccessKey = (k: unknown): k is AccessKey => ACCESS.some((a) => a.key === k);
export const accessLabel = (k: string) => ACCESS.find((a) => a.key === k)?.label ?? OWNER_ONLY[k] ?? (BIZ_MODULES.find((m) => m.key === k)?.label || "this page");

/** Sales report goes on and off for a business together with POS, and Staff transfer together with Staff, but each has its own level for a person. */
export const switchOf = (key: AccessKey): BizModule => (key === "sales" || key === "discount" ? "pos" : key === "transfer" ? "staff" : key);

type Person = { role: string; access?: Access };
export const levelOf = (me: Person, key: AccessKey): Level =>
  me.role === "owner" ? "full" : me.access?.[key] ?? ACCESS.find((a) => a.key === key)!.start;
/** Can this person open the module: it is on for the business and they have at least View only. */
export const canOpen = (me: Person, off: string[] | null | undefined, key: AccessKey) => isOn(off, switchOf(key)) && levelOf(me, key) !== "none";
export const canEdit = (me: Person, off: string[] | null | undefined, key: AccessKey) => isOn(off, switchOf(key)) && levelOf(me, key) === "full";

/** The access key a /app path belongs to, or undefined for pages everyone has. */
export const accessForPath = (path: string): AccessKey | undefined =>
  path === "/app/sales" || path.startsWith("/app/sales/") ? "sales" : path === "/app/transfer" || path.startsWith("/app/transfer/") ? "transfer" : moduleForPath(path);

/** Reads the saved levels of one login. `priv` is the older "can see salaries" switch, kept for logins made before levels. */
export function readAccess(saved: unknown, priv: unknown): Access {
  const a: Access = {};
  for (const [k, v] of Object.entries((saved ?? {}) as Record<string, unknown>)) if (isAccessKey(k) && isLevel(v)) a[k] = v;
  if (priv === true && !a.salary) a.salary = "full";
  return a;
}
export const roleName = (role: string) => (role === "owner" ? "Owner" : "Store manager");
