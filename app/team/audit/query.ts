import { requireSql } from "@/lib/db";

export const CATS = [["", "All actions"], ["security", "Logins & security"], ["team", "Team & roles"], ["leads", "Leads"], ["login_as", "Log in as business"], ["modules", "Module switches"], ["payments", "Payments"]] as const;
export type AuditFilter = { cat: string; who: string; days: string };

export function readFilter(sp: Record<string, string | undefined>): AuditFilter {
  return {
    cat: CATS.some(([k]) => k === sp.cat) ? sp.cat! : "",
    who: /^\d+$/.test(sp.who || "") ? sp.who! : "",
    days: ["1", "7", "30", "365"].includes(sp.days || "") ? sp.days! : "30",
  };
}

export async function auditRows(f: AuditFilter, limit: number, offset = 0) {
  return (await requireSql()`
    SELECT id, created_at, actor_id, actor_name, actor_role, category, action, target, details, ip
    FROM audit_log
    WHERE created_at > now() - make_interval(days => ${Number(f.days)})
      AND (${f.cat} = '' OR category = ${f.cat})
      AND (${f.who} = '' OR actor_id = ${Number(f.who) || 0})
    ORDER BY created_at DESC, id DESC
    LIMIT ${limit} OFFSET ${offset}`) as Record<string, string | number | Date | null>[];
}
