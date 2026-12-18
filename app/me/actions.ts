"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { currentUser } from "@/lib/users";
import type { ActionState } from "@/app/app/actions";

export async function saveProfile(_: ActionState, f: FormData): Promise<ActionState> {
  const me = await currentUser();
  if (!me || me.kind !== "customer" || !me.phone) return { error: "Please sign in again." };
  const name = String(f.get("name") || "").trim().slice(0, 120);
  const bday = String(f.get("birthday") || "");
  if (bday && !/^\d{4}-\d{2}-\d{2}$/.test(bday)) return { error: "Please pick a valid birthday." };
  try {
    const sql = requireSql();
    await sql`UPDATE users SET name = ${name} WHERE id = ${me.id}`;
    // Share name and birthday with the shops that already have you as a customer, so they can send birthday offers.
    // A saved birthday stays: it decides birthday coupons, so changing it every month would give one each time.
    await sql`UPDATE customers SET name = CASE WHEN ${name} <> '' THEN ${name} ELSE name END,
                                   birthday = COALESCE(birthday, ${bday || null}::date)
              WHERE phone = ${me.phone}`;
    revalidatePath("/me", "layout");
    return { ok: true, message: "Profile saved." };
  } catch (e) {
    console.error("[me/profile]", (e as Error)?.message);
    return { error: "Could not save. Please try again." };
  }
}
