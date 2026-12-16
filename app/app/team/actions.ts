"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireBusiness } from "@/lib/biz";

/** The owner lets a manager's login see staff salaries and documents, or takes that away. */
export async function setStaffPrivate(f: FormData) {
  const { me, biz } = await requireBusiness();
  if (me.role !== "owner") return;
  await requireSql()`UPDATE users SET staff_private = ${f.get("allow") === "yes"}
    WHERE id = ${Number(f.get("user_id")) || 0} AND business_id = ${biz.id} AND kind = 'business' AND role <> 'owner'`;
  revalidatePath("/app/team");
}
