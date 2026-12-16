"use server";
import { revalidatePath } from "next/cache";
import { requireSql } from "@/lib/db";
import { requireBusiness } from "@/lib/biz";
import { normalizeStandee } from "@/lib/standee";
import { ensureStandeeTable } from "@/lib/standee-db";
import type { ActionState } from "../actions";

const MAX_LOGO = 400_000; // characters of data URL (~300 KB image); the editor resizes logos well under this

export async function saveStandee(_: ActionState, f: FormData): Promise<ActionState> {
  const { me, biz } = await requireBusiness();
  if (me.role !== "owner") return { error: "Only the owner can change the standee design." };
  let raw: unknown;
  try { raw = JSON.parse(String(f.get("settings") ?? "{}")); } catch { return { error: "Something went wrong. Reload and try again." }; }
  const s = normalizeStandee(raw);
  const logo = String(f.get("logo") ?? "");
  if (logo && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo)) return { error: "The logo must be a PNG, JPG or WebP image." };
  if (logo.length > MAX_LOGO) return { error: "The logo is too large. Try a smaller image." };
  await ensureStandeeTable();
  await requireSql()`INSERT INTO qr_standee (business_id, settings, logo, updated_at)
    VALUES (${biz.id}, ${JSON.stringify(s)}::jsonb, ${logo}, now())
    ON CONFLICT (business_id) DO UPDATE SET settings = EXCLUDED.settings, logo = EXCLUDED.logo, updated_at = now()`;
  revalidatePath("/app/qr-standee");
  return { ok: true, message: "Standee design saved. Print it from QR menu or Reviews." };
}
