import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireSql } from "./db";
import { COOKIE as ADMIN_COOKIE, verifySession } from "./auth";
import { sessionClaims } from "./users";
import { isLeadRole, isRole, roleLabel, ROLES, type Role } from "./team-roles";

// ── Roles ────────────────────────────────────────────────
export { ROLES, ROLE_LABEL, roleLabel, isRole, isLeadRole, MEMBER_ROLES, type Role } from "./team-roles";

// ── Permissions ──────────────────────────────────────────
// Modules have a level; sensitive actions are yes / no.
export const LEVELS = ["full", "all", "own", "view", "none"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<string, string> = { full: "Full", all: "All, no delete", own: "Own only", view: "View", none: "—", yes: "Yes", no: "No" };

export const MODULE_PERMS = [
  { key: "dashboard", label: "Dashboard & monitoring" },
  { key: "leads", label: "Leads" },
  { key: "followups", label: "Demos & follow-ups" },
  { key: "businesses", label: "Businesses" },
  { key: "modules", label: "Business modules (switch on/off)" },
  { key: "payments", label: "Plans & payments" },
  { key: "tickets", label: "Support tickets" },
  { key: "team", label: "Team & roles" },
  { key: "audit", label: "Audit log" },
] as const;
export const ACTION_PERMS = [
  { key: "login_as", label: "Log in as business (support mode)" },
  { key: "record_payment", label: "Record a payment" },
  { key: "discount", label: "Give discount or refund" },
  { key: "export", label: "Export data (CSV)" },
  { key: "delete", label: "Delete records" },
] as const;
export type PermKey = (typeof MODULE_PERMS)[number]["key"] | (typeof ACTION_PERMS)[number]["key"];
export const isActionPerm = (k: string) => ACTION_PERMS.some((a) => a.key === k);

type Matrix = Record<Exclude<Role, "admin">, Record<PermKey, string>>;
/** Starting permissions. The super admin can change them on the Team & roles page. The super admin role always has everything. */
export const DEFAULTS: Matrix = {
  manager: { dashboard: "full", leads: "full", followups: "full", businesses: "all", modules: "full", payments: "all", tickets: "full", team: "own", audit: "view",
             login_as: "yes", record_payment: "yes", discount: "no", export: "yes", delete: "no" },
  project_manager: { dashboard: "view", leads: "view", followups: "all", businesses: "all", modules: "all", payments: "view", tickets: "all", team: "view", audit: "none",
             login_as: "yes", record_payment: "no", discount: "no", export: "no", delete: "no" },
  developer: { dashboard: "view", leads: "none", followups: "none", businesses: "view", modules: "view", payments: "none", tickets: "all", team: "none", audit: "view",
             login_as: "no", record_payment: "no", discount: "no", export: "no", delete: "no" },
  sales:   { dashboard: "own", leads: "own", followups: "own", businesses: "view", modules: "none", payments: "view", tickets: "view", team: "none", audit: "none",
             login_as: "no", record_payment: "no", discount: "no", export: "no", delete: "no" },
  support: { dashboard: "own", leads: "none", followups: "own", businesses: "view", modules: "none", payments: "none", tickets: "own", team: "none", audit: "none",
             login_as: "yes", record_payment: "no", discount: "no", export: "no", delete: "no" },
};
export type Perms = Record<PermKey, string>;
const ALL_FULL = Object.fromEntries([...MODULE_PERMS, ...ACTION_PERMS].map((p) => [p.key, isActionPerm(p.key) ? "yes" : "full"])) as Perms;

/** The whole matrix: defaults with the saved changes on top. */
export async function loadMatrix(): Promise<Record<Role, Perms>> {
  const rows = (await requireSql()`SELECT role, action, level FROM role_permissions`) as { role: string; action: string; level: string }[];
  const m = Object.fromEntries(ROLES.map((r) => [r, { ...(r === "admin" ? ALL_FULL : DEFAULTS[r]) }])) as Record<Role, Perms>;
  for (const r of rows) if (r.role !== "admin" && isRole(r.role) && r.action in m[r.role]) m[r.role][r.action as PermKey] = r.level;
  // Only the super admin and managers can ever change team members.
  for (const r of ROLES) if (!isLeadRole(r) && canEdit(m[r], "team")) m[r].team = "view";
  return m;
}

/** Can see the module at all? */
export const canView = (p: Perms, k: PermKey) => !!p[k] && p[k] !== "none" && p[k] !== "no";
/** Can add or change things in it (own rows only when the level is "own"). */
export const canEdit = (p: Perms, k: PermKey) => ["full", "all", "own", "yes"].includes(p[k]);
/** Sees everyone's rows, not just their own. */
export const seesAll = (p: Perms, k: PermKey) => ["full", "all", "view"].includes(p[k]);
export const canDelete = (p: Perms, k: PermKey) => p[k] === "full" && p.delete === "yes";

// ── Who is signed in ─────────────────────────────────────
export type TeamMe = { id: number | null; name: string; email: string | null; role: Role; viaAdmin: boolean };

async function loadMe(): Promise<TeamMe | null> {
  const claims = await sessionClaims();
  if (claims?.kind === "team") {
    const [u] = await requireSql()`SELECT id, name, email, role FROM users
      WHERE id = ${claims.uid} AND kind = 'team' AND active AND session_version = ${claims.sv ?? 1}`;
    if (u) return { id: Number(u.id), name: u.name || u.email, email: u.email, role: isRole(u.role) ? u.role : "sales", viaAdmin: false };
  }
  // The /admin login (ADMIN_USERNAME / ADMIN_PASSWORD) is the super admin too.
  if (await verifySession((await cookies()).get(ADMIN_COOKIE)?.value)) return { id: null, name: "Super admin", email: null, role: "admin", viaAdmin: true };
  return null;
}

/** For pages under /team: the team member and their permissions, or off to the login page. */
export const requireTeam = cache(async (): Promise<{ me: TeamMe; perms: Perms; matrix: Record<Role, Perms> }> => {
  const me = await loadMe();
  if (!me) redirect("/login?tab=team");
  const matrix = await loadMatrix();
  return { me, perms: matrix[me.role], matrix };
});

/** Page guard: sends people without access back to the team home with a note. */
export async function requirePerm(key: PermKey, mode: "view" | "edit" = "view") {
  const t = await requireTeam();
  if (!(mode === "view" ? canView : canEdit)(t.perms, key)) redirect(`/team?denied=${key}`);
  return t;
}

/** Can this person change that team member? Managers: never a super admin or manager, and only their own team when the level is "Own only". */
export function canManageMember(me: TeamMe, perms: Perms, m: { role: unknown; manager_id: unknown }) {
  if (me.role === "admin") return true;
  if (me.role !== "manager" || !canEdit(perms, "team") || isLeadRole(String(m.role))) return false;
  return seesAll(perms, "team") || (me.id !== null && Number(m.manager_id) === me.id);
}

// ── Audit log ────────────────────────────────────────────
export type AuditCategory = "security" | "team" | "leads" | "modules" | "payments" | "login_as" | "other";

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") || h.get("x-real-ip") || "").split(",")[0].trim().slice(0, 64);
}

export async function audit(
  actor: { id: number | null; name: string; role: string } | null,
  category: AuditCategory, action: string, target = "", details = "", meta: Record<string, unknown> = {},
) {
  try {
    await requireSql()`INSERT INTO audit_log (actor_id, actor_name, actor_role, category, action, target, details, meta, ip)
      VALUES (${actor?.id ?? null}, ${actor?.name ?? "Unknown"}, ${actor ? roleLabel(actor.role) : ""}, ${category}, ${action},
              ${target.slice(0, 200)}, ${details.slice(0, 500)}, ${JSON.stringify(meta)}, ${await clientIp().catch(() => "")})`;
  } catch (e) {
    console.error("[audit]", (e as Error).message); // never block the real action because the log failed
  }
}
