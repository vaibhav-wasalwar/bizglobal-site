// BizGlobal team roles. No server code here, so client components can use it too.
export const ROLES = ["admin", "manager", "project_manager", "developer", "sales", "support"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = {
  admin: "Super admin", manager: "Manager", project_manager: "Project manager", developer: "Developer", sales: "Sales", support: "Support",
};
export const roleLabel = (r: string) => ROLE_LABEL[r as Role] ?? r;
export const isRole = (r: unknown): r is Role => ROLES.includes(r as Role);

/** Only the super admin can add or change these. Managers add and change everyone else. */
export const isLeadRole = (r: string) => r === "admin" || r === "manager";
export const MEMBER_ROLES = ROLES.filter((r) => !isLeadRole(r));
