export const firstName = (n: string) => (n || "").trim().split(/\s+/)[0] || "there";

type Tpl = { reply_5: string; reply_4: string; reply_3: string; reply_low: string };

/** The owner's reply template for a star rating, with {name} filled in. Empty for 1–2★ unless they wrote one. */
export function templateReply(s: Tpl, rating: number, name: string) {
  const t = rating >= 5 ? s.reply_5 : rating === 4 ? s.reply_4 : rating === 3 ? s.reply_3 : s.reply_low;
  return (t || "").replace(/\{name\}/g, firstName(name));
}

/** A suggested reply when there is no template (always polite, apologises for low ratings, no discounts). */
export function suggestReply(rating: number, name: string, comment: string, business: string) {
  const fn = firstName(name);
  const c = comment.toLowerCase();
  const liked = ["food", "service", "staff", "ambience", "coffee", "taste", "haircut", "price", "cleanliness"].find((w) => c.includes(w));
  if (rating >= 4) return `Thank you so much, ${fn}! We're really happy you enjoyed ${liked ? `our ${liked}` : `your visit to ${business}`}. Your kind words mean a lot to the whole team. See you again soon!`;
  if (rating === 3) return `Thank you for your feedback, ${fn}. We're glad some things worked for you, and we'd love to know what would make your next visit a 5-star one. Please drop by and tell us.`;
  return `Hi ${fn}, we're truly sorry your experience${liked ? ` with our ${liked}` : ""} wasn't up to the mark. This isn't the standard we aim for. Please contact us directly so we can make it right.`;
}
