/**
 * Owner replies to Google reviews, written by Gemini to fit the star rating.
 * Uses the same GEMINI_API_KEY / GEMINI_MODEL as the review page (lib/review-ai.ts).
 * If the key is missing or Gemini fails, a ready-made polite reply is used, so auto-reply never gets stuck.
 */
import { gemini } from "./review-ai";
import { firstName, suggestReply } from "./google";

export type ReplyBiz = { name: string; category?: string; city?: string; contact?: string };

export const aiConfigured = () => !!process.env.GEMINI_API_KEY;

const TONE: Record<number, string> = {
  5: "The customer loved it. Thank them warmly, mention one thing they liked (only if they said it), and invite them back.",
  4: "The customer was happy. Thank them, mention what they liked (only if they said it), and say you'd love to make the next visit a 5-star one.",
  3: "The customer had a mixed visit. Thank them for honest feedback, acknowledge the point they raised (if any) without excuses, and say you're working on it. Invite them to share more.",
  2: "The customer was unhappy. Apologise sincerely for the specific problem they mention, don't argue or make excuses, and invite them to contact you so you can make it right.",
  1: "The customer was very unhappy. Apologise sincerely and take responsibility for the specific problem they mention, don't argue or make excuses, and invite them to contact you directly so you can make it right.",
};

/** "919876543210" -> "+91 98765 43210"; other numbers as "+<digits>". Empty if not a phone number. */
export function showPhone(raw: string) {
  const d = (raw || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  if (d.length === 10) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  return d.length >= 8 ? `+${d}` : "";
}

/** A public owner reply that fits the rating. `ai` says whether Gemini wrote it. */
export async function writeOwnerReply(o: { biz: ReplyBiz; rating: number; reviewer: string; comment: string; previous?: string }): Promise<{ text: string; ai: boolean }> {
  const rating = Math.min(5, Math.max(1, Math.round(o.rating)));
  const name = firstName(o.reviewer);
  const contact = rating <= 3 ? showPhone(o.biz.contact || "") : "";
  const prompt = [
    `You are the owner of "${o.biz.name}"${o.biz.category ? `, a ${o.biz.category}` : ""}${o.biz.city ? ` in ${o.biz.city}` : ""}, replying publicly to a Google review.`,
    `Reviewer's first name: ${name}`,
    `Rating: ${rating} out of 5 stars`,
    o.comment ? `Review text: """${o.comment.slice(0, 1500)}"""` : "The review has no text, only stars.",
    TONE[rating],
    contact ? `If you invite them to contact you, give this number: ${contact}.` : rating <= 3 ? "Ask them to contact the team directly; do not invent a phone number or email." : "",
    o.previous ? `Write it differently from this earlier version: "${o.previous.slice(0, 500)}".` : "",
    "Rules: 1 to 3 short sentences, under 60 words. Address them by first name. Reply in the same language as the review (English, Hindi or Hinglish); English if there is no text.",
    "Never offer discounts, refunds or freebies, never invent facts, staff names or dishes they didn't mention, never mention the star rating, no hashtags, no emojis, no quotation marks. Do not sign with a name.",
    "Return only the reply text.",
  ].filter(Boolean).join("\n");

  if (aiConfigured()) {
    try {
      const text = (await gemini(prompt, { temperature: 0.8, maxOutputTokens: 300 })).replace(/^["']|["']$/g, "").trim();
      if (text) return { text: text.slice(0, 1000), ai: true };
    } catch (e) {
      console.error("[reply-ai]", (e as Error)?.message);
    }
  }
  let text = suggestReply(rating, o.reviewer, o.comment, o.biz.name);
  if (contact && rating <= 2) text = text.replace("Please contact us directly", `Please call or WhatsApp us on ${contact}`);
  return { text, ai: false };
}
