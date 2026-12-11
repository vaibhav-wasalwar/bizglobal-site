import { apiBusiness } from "@/lib/biz";
import { cancelBill } from "@/lib/billing";
import { fail, ok } from "@/lib/api";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await apiBusiness("pos");
  if (!ctx) return fail("Please sign in again.", 401);
  const { id } = await params;
  const r = await cancelBill(ctx.biz, Number(id));
  return r.error ? fail(r.error) : ok();
}
