import type { PermKey } from "@/lib/team";

export type TeamNavItem = { href: string; label: string; icon: string; perm: PermKey; soon?: boolean };
// Built module by module. Items marked soon show in the menu but are not open yet.
export const TEAM_NAV: { title: string; items: TeamNavItem[] }[] = [
  { title: "MONITOR", items: [
    { href: "/team", label: "Dashboard", icon: "dashboard", perm: "dashboard" },
    { href: "/team/monitoring", label: "Data monitoring", icon: "activity", perm: "dashboard", soon: true },
  ] },
  { title: "SELL", items: [
    { href: "/team/leads", label: "Leads", icon: "target", perm: "leads", soon: true },
    { href: "/team/calendar", label: "Demos & follow-ups", icon: "calendar", perm: "followups", soon: true },
  ] },
  { title: "CLIENTS", items: [
    { href: "/team/businesses", label: "Businesses", icon: "store", perm: "businesses", soon: true },
    { href: "/team/onboarding", label: "Onboarding", icon: "check", perm: "businesses", soon: true },
    { href: "/team/payments", label: "Plans & payments", icon: "rupee", perm: "payments", soon: true },
    { href: "/team/tickets", label: "Support tickets", icon: "ticket", perm: "tickets", soon: true },
  ] },
  { title: "ADMIN", items: [
    { href: "/team/members", label: "Team & roles", icon: "users", perm: "team" },
    { href: "/team/audit", label: "Audit log", icon: "list", perm: "audit" },
  ] },
];
