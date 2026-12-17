import { apiModule } from "@/lib/biz";
import { logActivity } from "@/lib/activity";
import { requireSql } from "@/lib/db";
import { fail, handler, ok, s } from "@/lib/api";
import { ensureOrderColumns, guestState } from "@/lib/guest-orders";
import { normalizePhone } from "@/lib/users";

// POST {table, action: "free"}            clears the table's phone lock (only when nothing is unpaid)
// POST {table, action: "number", phone}   lets this number order on an occupied table
export const POST = handler(async (body) => {
  const ctx = await apiModule("full", "pos");
  if (ctx instanceof Response) return ctx;
  await ensureOrderColumns();
  const sql = requireSql();
  const table = s(body.table, 30);
  const [t] = await sql`SELECT id FROM dining_tables WHERE business_id = ${ctx.biz.id} AND name = ${table}`;
  if (!t) return fail("Table not found.", 404);
  const [o] = await sql`SELECT count(*)::int AS n FROM orders WHERE business_id = ${ctx.biz.id} AND table_name = ${table} AND status NOT IN ('billed', 'cancelled')`;
  if (body.action === "free") {
    if (o.n > 0) return fail(`This table has ${o.n} unpaid order${o.n > 1 ? "s" : ""}. Bill or cancel ${o.n > 1 ? "them" : "it"} first.`, 409);
    await sql`UPDATE dining_tables SET lock_phone = NULL, lock_at = NULL WHERE id = ${t.id}`;
    logActivity(ctx.me, "pos", `Freed table ${table}`);
    return ok();
  }
  if (body.action === "number") {
    const phone = normalizePhone(s(body.phone, 30));
    if (!phone) return fail("Please enter a valid mobile number.");
    if (o.n === 0) return fail("This table is free, so any number can order on it.");
    const st = await guestState(ctx.biz.id, table, phone);
    if (st.block?.kind === "phone") return fail(`This number has an unpaid order at ${st.block.table}. Bill it first.`);
    await sql`UPDATE dining_tables SET lock_phone = ${phone}, lock_at = now() WHERE id = ${t.id}`;
    return ok({ phone });
  }
  return fail("Unknown action.");
});
