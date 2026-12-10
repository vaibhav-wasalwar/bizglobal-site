"use server";
import { requireSql } from "@/lib/db";
import { normalizePhone } from "@/lib/users";
import { complaintWaLink } from "@/lib/review-link";

export type FeedbackState = { done?: boolean; error?: string; googleUrl?: string; whatsappUrl?: string; rating?: number };

// Public: a customer rates the business on the counter screen / QR page.
export async function submitFeedback(_: FeedbackState, f: FormData): Promise<FeedbackState> {
  const slug = String(f.get("slug") || "");
  const rating = Math.floor(Number(f.get("rating")));
  if (!(rating >= 1 && rating <= 5)) return { error: "Please tap a star rating." };
  if (String(f.get("website") || "")) return { done: true }; // honeypot
  try {
    const sql = requireSql();
    const [biz] = await sql`SELECT id, name, google_review_url, review_whatsapp FROM businesses WHERE feedback_slug = ${slug}`;
    if (!biz) return { error: "This feedback page no longer exists." };
    const phone = normalizePhone(String(f.get("phone") || "").slice(0, 30));
    let customerId: number | null = null;
    if (phone) {
      const [c] = await sql`INSERT INTO customers (business_id, phone, name) VALUES (${biz.id}, ${phone}, ${String(f.get("name") || "").slice(0, 120)})
                            ON CONFLICT (business_id, phone) DO UPDATE SET name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE customers.name END
                            RETURNING id`;
      customerId = c.id;
    }
    const comment = String(f.get("comment") || "").trim().slice(0, 2000);
    const name = String(f.get("name") || "").trim().slice(0, 120);
    await sql`INSERT INTO feedback (business_id, customer_id, rating, comment, name, phone)
              VALUES (${biz.id}, ${customerId}, ${rating}, ${comment}, ${name}, ${phone})`;
    if (rating >= 4) return { done: true, rating, googleUrl: biz.google_review_url || undefined };
    const wa = String(biz.review_whatsapp || "");
    return { done: true, rating, whatsappUrl: wa ? complaintWaLink(wa, String(biz.name), rating, comment.slice(0, 600), name) : undefined };
  } catch (e) {
    console.error("[feedback]", (e as Error)?.message);
    return { error: "Could not save your feedback. Please try again." };
  }
}
