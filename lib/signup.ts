import { requireSql } from "./db";
import { s } from "./api";
import { emailOk, normalizeEmail, normalizePhone } from "./users";

/** Self-serve signup from the plans section ("Get Basic / Growth / Pro"). */
export const TRIAL_DAYS = 3;

export const BUSINESS_TYPES = [
  "Café & Restaurant", "Bakery & Sweets", "Salon & Spa", "Gym & Fitness", "Retail shop",
  "Clinic & Pharmacy", "Gaming club", "Hotel & Stay", "Other",
];

export const COUNTRY_CODES = [["91", "+91"], ["971", "+971"], ["1", "+1"], ["44", "+44"]] as const;

export type Cycle = "monthly" | "yearly";

export type SignupDetails = {
  plan: string; cycle: Cycle; businessName: string; type: string; name: string;
  country: string; phone: string; email: string; city: string; promo: string;
};

/** Cleans and checks step 1 ("Your business"). Returns the cleaned details or an error message. */
export function readDetails(body: Record<string, unknown>, needEmail = true): { d?: SignupDetails; error?: string } {
  const country = COUNTRY_CODES.some(([c]) => c === body.country) ? String(body.country) : "91";
  const d: SignupDetails = {
    plan: s(body.plan, 40),
    cycle: body.cycle === "yearly" ? "yearly" : "monthly",
    businessName: s(body.businessName, 160),
    type: BUSINESS_TYPES.includes(s(body.type, 60)) ? s(body.type, 60) : "Other",
    name: s(body.name, 120),
    country,
    phone: normalizePhone(s(body.phone, 30), country),
    email: normalizeEmail(s(body.email, 200)),
    city: s(body.city, 80),
    promo: s(body.promo, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
  };
  if (!d.businessName) return { error: "Please enter your business name." };
  if (!d.name) return { error: "Please enter your name." };
  if (!d.phone) return { error: "Please enter a valid WhatsApp number." };
  if (needEmail && !emailOk(d.email)) return { error: "Please enter a valid email." };
  if (d.email && !emailOk(d.email)) return { error: "Please enter a valid email." };
  return { d };
}

/** The plan row from Neon by slug (id + prices), or null. */
export async function findPlan(slug: string) {
  const sql = requireSql();
  const [p] = await sql`SELECT id, name, price_monthly, price_yearly FROM plans WHERE slug = ${slug} AND active`;
  return (p as { id: number; name: string; price_monthly: number; price_yearly: number } | undefined) ?? null;
}

/** "Growth plan · yearly (₹8,990/year) · promo SAVE10" — used in lead messages and team notes. */
export function planLine(plan: { name: string; price_monthly: number; price_yearly: number } | null, d: SignupDetails) {
  const price = plan ? (d.cycle === "yearly" ? `₹${plan.price_yearly.toLocaleString("en-IN")}/year` : `₹${plan.price_monthly.toLocaleString("en-IN")}/month`) : "";
  return [`${plan?.name ?? d.plan} plan · ${d.cycle}${price ? ` (${price})` : ""}`, d.type, d.promo ? `promo ${d.promo}` : ""].filter(Boolean).join(" · ");
}

/** Monthly value of the plan, for the team's lead pipeline. */
export const monthlyValue = (plan: { price_monthly: number; price_yearly: number } | null, cycle: Cycle) =>
  plan ? (cycle === "yearly" ? Math.round(plan.price_yearly / 12) : plan.price_monthly) : 0;
