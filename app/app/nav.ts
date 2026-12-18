export type NavItem = { href: string; label: string; icon: string; soon?: boolean; owner?: boolean; sub?: { tab: string; label: string }[] };
// owner: only the owner sees it. Store managers see the modules they were given (lib/access.ts).
export const INVENTORY_TABS = [{ tab: "stock", label: "Items" }, { tab: "purchases", label: "Purchases" }, { tab: "recipes", label: "Recipes" }, { tab: "waste", label: "Wastage" }, { tab: "count", label: "Stock count" }];
export const NAV: { title: string; items: NavItem[] }[] = [
  { title: "DAILY", items: [
    { href: "/app", label: "Dashboard", icon: "dashboard" },
    { href: "/app/customers", label: "Customers", icon: "users" },
    { href: "/app/reviews", label: "Reviews & feedback", icon: "star" },
    { href: "/app/alerts", label: "Alerts", icon: "bell" },
    { href: "/app/pos", label: "POS & billing", icon: "rupee" },
    { href: "/app/orders", label: "Orders", icon: "receipt" },
    { href: "/app/qr-menu", label: "QR menu", icon: "utensils" },
    { href: "/app/inventory", label: "Inventory", icon: "box", sub: INVENTORY_TABS },
    { href: "/app/staff", label: "Staff & attendance", icon: "clock" },
    { href: "/app/transfer", label: "Staff transfer", icon: "swap" },
    { href: "/app/requests", label: "Requests", icon: "send" },
  ] },
  { title: "GROW", items: [
    { href: "/app/offers", label: "Offers & coupons", icon: "tag" },
    { href: "/app/loyalty", label: "Loyalty card", icon: "card" },
    { href: "/app/whatsapp", label: "WhatsApp", icon: "chat" },
    { href: "/app/google-reply", label: "Google auto-reply", icon: "star" },
    { href: "/app/seo", label: "Keywords & SEO", icon: "sparkle" },
  ] },
  { title: "MONEY", items: [
    { href: "/app/sales", label: "Sales report", icon: "activity" },
    { href: "/app/salary", label: "Salary", icon: "rupee" },
    { href: "/app/accounts", label: "Accounts & GST", icon: "chart" },
  ] },
  { title: "ACCOUNT", items: [
    { href: "/app/settings", label: "Business settings", icon: "store", owner: true },
    { href: "/app/billing", label: "Plan & billing", icon: "card", owner: true },
    { href: "/app/team", label: "Team & access", icon: "shield", owner: true },
    { href: "/app/activity", label: "Activity log", icon: "list", owner: true },
    { href: "/app/help", label: "Help & support", icon: "help" },
  ] },
];
