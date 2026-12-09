"use server";
import { requireSql } from "@/lib/db";
import { normalizePhone } from "@/lib/users";

export type FeedbackState = { done?: boolean; error?: string; googleUrl?: string; rating?: number };

// Public: a customer rates the business on the counter screen / QR page.
export async function submitFeedback(_: FeedbackState, f: FormData): Promise<FeedbackState> {
  const slug = String(f.get("slug") || "");
  const rating = Math.floor(Number(f.get("rating")));
  if (!(rating >= 1 && rating <= 5)) return { error: "Please tap a star rating." };
  if (String(f.get("website") || "")) return { done: true }; // honeypot
  try {
    const sql = requireSql();
    const [biz] = await sql`SELECT id, google_review_url FROM businesses WHERE feedback_slug = ${slug}`;
    if (!biz) return { error: "This feedback page no longer exists." };
    const phone = normalizePhone(String(f.get("phone") || "").slice(0, 30));
    let customerId: number | null = null;
    if (phone) {
      const [c] = await sql`INSERT INTO customers (business_id, phone, name) VALUES (${biz.id}, ${phone}, ${String(f.get("name") || "").slice(0, 120)})
                            ON CONFLICT (business_id, phone) DO UPDATE SET name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE customers.name END
                            RETURNING id`;
      customerId = c.id;
    }
    await sql`INSERT INTO feedback (business_id, customer_id, rating, comment, name, phone)
              VALUES (${biz.id}, ${customerId}, ${rating}, ${String(f.get("comment") || "").slice(0, 2000)}, ${String(f.get("name") || "").slice(0, 120)}, ${phone})`;
    return { done: true, rating, googleUrl: rating >= 4 && biz.google_review_url ? biz.google_review_url : undefined };
  } catch (e) {
    console.error("[feedback]", (e as Error)?.message);
    return { error: "Could not save your feedback. Please try again." };
  }
}
