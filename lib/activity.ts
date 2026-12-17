import { after } from "next/server";
import { requireSql } from "./db";
import type { AccessKey } from "./access";

type Who = { id: number; name: string; email?: string | null; role: string; business_id: number | null };
export type ActivityModule = AccessKey | "login" | "team" | "settings" | "alerts";

/** Writes one line in the owner's Activity log, after the response is sent. Never stops the action it belongs to. */
export function logActivity(me: Who, module: ActivityModule, action: string) {
  after(async () => {
    try {
      await requireSql()`INSERT INTO business_activity (business_id, user_id, user_name, user_role, module, action)
        VALUES (${me.business_id}, ${me.id}, ${me.name || me.email || "Someone"}, ${me.role}, ${module}, ${action.slice(0, 300)})`;
    } catch (e) { console.error("[activity]", (e as Error).message); }
  });
}

/** A blocked try at opening a page. The same person and page is written at most once in 5 minutes. */
export function logBlocked(me: Who, module: string, label: string) {
  const action = `Tried to open ${label} (blocked)`;
  after(async () => {
    try {
      await requireSql()`INSERT INTO business_activity (business_id, user_id, user_name, user_role, module, action)
        SELECT ${me.business_id}, ${me.id}, ${me.name || me.email || "Someone"}, ${me.role}, ${module}, ${action}
        WHERE NOT EXISTS (SELECT 1 FROM business_activity WHERE user_id = ${me.id} AND action = ${action} AND created_at > now() - interval '5 minutes')`;
    } catch (e) { console.error("[activity]", (e as Error).message); }
  });
}
