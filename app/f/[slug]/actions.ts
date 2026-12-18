"use server";
import { requireSql } from "@/lib/db";
import { openLink } from "@/lib/public-link";
import { normalizePhone } from "@/lib/users";
import { headers } from "next/headers";
import { complaintWaLink, waMessageLink } from "@/lib/review-link";
import { allow, ipOf } from "@/lib/limit";
import { generateReviewText, randomKeywords, type BizInfo } from "@/lib/review-ai";

export type FeedbackState = { done?: boolean; error?: string; googleUrl?: string; whatsappUrl?: string; rating?: number };

// Per-address limit so the public page can't be used to burn the Gemini quota or fill a shop with fake ratings.
const allowed = async (what: "ai" | "rate") => allow(`${what}:${ipOf(await headers())}`, 30, 10);

async function loadBiz(slug: string): Promise<BizInfo | null> {
  const sql = requireSql();
  const link = await openLink(String(slug));
  if (!link) return null;
  const [biz] = await sql`SELECT id, name, category, description, city FROM businesses WHERE id = ${link.bizId}`;
  if (!biz) return null;
  const items = await sql`SELECT name FROM menu_items WHERE business_id = ${biz.id} AND on_menu AND available
                          ORDER BY bestseller DESC, random() LIMIT 30`;
  return {
    id: Number(biz.id), name: String(biz.name), category: String(biz.category || ""),
    description: String(biz.description || ""), city: String(biz.city || ""),
    items: items.map((i) => String(i.name)),
  };
}

function cleanWords(list: unknown): string[] {
  return (Array.isArray(list) ? list : []).map((w) => String(w).trim().slice(0, 40)).filter(Boolean).slice(0, 10);
}

/**
 * Public: writes review text that matches the chosen stars (Gemini, with a template fallback).
 * keywords: the ones the guest picked, mentioned in the review.
 * withKeywords: also return 5 fresh random keywords for this business (not the ones in `shown`).
 */
export async function draftReview(slug: string, rating: number, opts: { keywords?: string[]; previous?: string; withKeywords?: boolean; shown?: string[] } = {}):
  Promise<{ text?: string; keywords?: string[]; error?: string }> {
  const r = Math.floor(Number(rating));
  if (!(r >= 1 && r <= 5)) return { error: "Please tap a star rating." };
  if (!(await allowed("ai"))) return { error: "Too many tries. Please edit the text yourself." };
  try {
    const biz = await loadBiz(slug);
    if (!biz) return { error: "This feedback page no longer exists." };
    const [review, keywords] = await Promise.all([
      generateReviewText({ biz, rating: r, keywords: cleanWords(opts.keywords), fresh: !!opts.previous }),
      opts.withKeywords ? randomKeywords(biz, r, cleanWords(opts.shown)) : Promise.resolve(undefined),
    ]);
    return { text: review.text, keywords };
  } catch (e) {
    console.error("[draftReview]", (e as Error)?.message);
    return { error: "Could not write a review right now. Please type your own." };
  }
}

// Public: 5 new random keywords for this business (no review written).
export async function moreKeywords(slug: string, rating: number, shown: string[] = []): Promise<{ keywords?: string[]; error?: string }> {
  const r = Math.floor(Number(rating));
  if (!(r >= 1 && r <= 5)) return { error: "Please tap a star rating." };
  if (!(await allowed("ai"))) return { error: "Too many tries. Please wait a few minutes." };
  try {
    const biz = await loadBiz(slug);
    if (!biz) return { error: "This feedback page no longer exists." };
    return { keywords: await randomKeywords(biz, r, cleanWords(shown)) };
  } catch (e) {
    console.error("[moreKeywords]", (e as Error)?.message);
    return { error: "Could not load keywords." };
  }
}

// Public: a customer rates the business on the counter screen / QR page.
export async function submitFeedback(_: FeedbackState, f: FormData): Promise<FeedbackState> {
  const slug = String(f.get("slug") || "");
  const rating = Math.floor(Number(f.get("rating")));
  if (!(rating >= 1 && rating <= 5)) return { error: "Please tap a star rating." };
  if (String(f.get("website") || "")) return { done: true }; // honeypot
  if (!(await allowed("rate"))) return { error: "Too many ratings from this network. Please try again in a few minutes." };
  try {
    const sql = requireSql();
    const link = await openLink(slug);
    if (!link) return { error: "This feedback page no longer exists." };
    const [biz] = await sql`SELECT id, name, google_review_url, review_whatsapp FROM businesses WHERE id = ${link.bizId}`;
    if (!biz) return { error: "This feedback page no longer exists." };
    const phone = normalizePhone(String(f.get("phone") || "").slice(0, 30));
    let customerId: number | null = null;
    if (phone) {
      const [d] = await sql`SELECT count(*)::int AS n FROM feedback WHERE business_id = ${biz.id} AND phone = ${phone} AND created_at > now() - interval '1 day'`;
      if (d.n >= 5) return { error: "You have already rated this shop today. Thank you!" };
      // Anyone can type any number here, so this never changes the name of a customer the shop already has.
      const [c] = await sql`INSERT INTO customers (business_id, phone, name) VALUES (${biz.id}, ${phone}, ${String(f.get("name") || "").slice(0, 120)})
                            ON CONFLICT (business_id, phone) DO UPDATE SET name = CASE WHEN customers.name = '' THEN excluded.name ELSE customers.name END
                            RETURNING id`;
      customerId = c.id;
    }
    const comment = String(f.get("comment") || "").trim().slice(0, 2000);
    const name = String(f.get("name") || "").trim().slice(0, 120);
    await sql`INSERT INTO feedback (business_id, customer_id, rating, comment, name, phone)
              VALUES (${biz.id}, ${customerId}, ${rating}, ${comment}, ${name}, ${phone})`;
    if (rating >= 4) return { done: true, rating, googleUrl: biz.google_review_url || undefined };
    const wa = String(biz.review_whatsapp || "");
    if (!wa) return { done: true, rating };
    // AI-drafted (or customer-edited) message goes to the owner as written; old format if empty.
    const msg = [`Hi ${biz.name}, I rated my visit ${rating}/5 ${"★".repeat(rating)}.`, comment, name ? `– ${name}` : ""].filter(Boolean).join("\n\n");
    return { done: true, rating, whatsappUrl: comment ? waMessageLink(wa, msg.slice(0, 1500)) : complaintWaLink(wa, String(biz.name), rating, "", name) };
  } catch (e) {
    console.error("[feedback]", (e as Error)?.message);
    return { error: "Could not save your feedback. Please try again." };
  }
}
