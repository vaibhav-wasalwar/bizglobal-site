import { requireSql } from "@/lib/db";
import { fail, handler, ok } from "@/lib/api";
import { randomBytes } from "node:crypto";
import { currentUser } from "@/lib/users";

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Business owner creates a one-time invite code for a staff member.
export const POST = handler(async () => {
  const me = await currentUser();
  if (!me || me.kind !== "business" || me.role !== "owner" || !me.business_id) return fail("Only the business owner can invite staff.", 403);
  const code = Array.from(randomBytes(8), (b) => ALPHA[b % ALPHA.length]).join("");
  const sql = requireSql();
  await sql`INSERT INTO invites (code, business_id, created_by) VALUES (${code}, ${me.business_id}, ${me.id})`;
  return ok({ code });
});
