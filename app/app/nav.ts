export type NavItem = { href: string; label: string; icon: string; soon?: boolean };
export const NAV: { title: string; items: NavItem[] }[] = [
  { title: "DAILY", items: [
    { href: "/app", label: "Dashboard", icon: "▦" },
    { href: "/app/customers", label: "Customers", icon: "👥" },
    { href: "/app/reviews", label: "Reviews & feedback", icon: "☆" },
    { href: "/app/alerts", label: "Alerts", icon: "🔔" },
    { href: "/app/pos", label: "POS & billing", icon: "₹" },
    { href: "/app/orders", label: "Orders", icon: "🧾" },
    { href: "/app/qr-menu", label: "QR menu", icon: "🍴" },
    { href: "/app/staff", label: "Staff & attendance", icon: "◷" },
  ] },
  { title: "GROW", items: [
    { href: "/app/offers", label: "Offers & coupons", icon: "🏷" },
    { href: "/app/loyalty", label: "Loyalty card", icon: "▭" },
    { href: "/app/whatsapp", label: "WhatsApp", icon: "💬" },
    { href: "/app/google-reply", label: "Google auto-reply", icon: "★" },
    { href: "/app/seo", label: "Keywords & SEO", icon: "✳" },
  ] },
  { title: "MONEY", items: [
    { href: "/app/salary", label: "Salary", icon: "₹" },
    { href: "/app/accounts", label: "Accounts & GST", icon: "📈" },
  ] },
  { title: "ACCOUNT", items: [
    { href: "/app/settings", label: "Business settings", icon: "⚙" },
    { href: "/app/team", label: "Team & invites", icon: "👤" },
  ] },
];
