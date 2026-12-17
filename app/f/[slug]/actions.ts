"use server";
import { requireSql } from "@/lib/db";
import { openLink } from "@/lib/public-link";
import { normalizePhone } from "@/lib/users";
import { headers } from "next/headers";
import { complaintWaLink, waMessageLink } from "@/lib/review-link";
import { generateReviewText, randomKeywords, type BizInfo } from "@/lib/review-ai";

export type FeedbackState = { done?: boolean; error?: string; googleUrl?: string; whatsappUrl?: string; rating?: number };

// Simple per-IP limit so the public page can't be used to burn the Gemini quota.
const hits = new Map<string, number[]>();
function allowed(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  if (list.length >= 30) return false;
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return true;
}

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
  const h = await headers();
  const ip = (h.get("x-forwarded-for") || h.get("x-real-ip") || "anon").split(",")[0].trim();
  if (!allowed(ip)) return { error: "Too many tries. Please edit the text yourself." };
  try {
    const biz = await loadBiz(slug);
    if (!biz) return { error: "This feedback page no longer exists." };
    const [review, keywords] = await Promise.all([
      generateReviewText({ biz, rating: r, keywords: cleanWords(opts.keywords), previous: String(opts.previous || "").slice(0, 1000) }),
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
  try {
    const sql = requireSql();
    const link = await openLink(slug);
    if (!link) return { error: "This feedback page no longer exists." };
    const [biz] = await sql`SELECT id, name, google_review_url, review_whatsapp FROM businesses WHERE id = ${link.bizId}`;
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
    if (!wa) return { done: true, rating };
    // AI-drafted (or customer-edited) message goes to the owner as written; old format if empty.
    const msg = [`Hi ${biz.name}, I rated my visit ${rating}/5 ${"★".repeat(rating)}.`, comment, name ? `– ${name}` : ""].filter(Boolean).join("\n\n");
    return { done: true, rating, whatsappUrl: comment ? waMessageLink(wa, msg.slice(0, 1500)) : complaintWaLink(wa, String(biz.name), rating, "", name) };
  } catch (e) {
    console.error("[feedback]", (e as Error)?.message);
    return { error: "Could not save your feedback. Please try again." };
  }
}
