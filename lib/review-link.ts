/**
 * Turns what the owner pastes into a Google "write a review" link.
 * Accepts a full https link (g.page/r/..., search.google.com/local/writereview?placeid=..., maps link)
 * or a bare Google Place ID (starts with "ChIJ"). Returns "" for empty, null if it can't be used.
 */
export function googleReviewUrl(input: string): string | null {
  const v = input.trim();
  if (!v) return "";
  if (/^https:\/\/\S+$/.test(v)) return v;
  if (/^[A-Za-z0-9_-]{20,}$/.test(v)) return `https://search.google.com/local/writereview?placeid=${v}`;
  return null;
}

/** wa.me link that opens a chat with the business, with the customer's complaint already typed in. */
export function complaintWaLink(phone: string, bizName: string, rating: number, comment: string, name: string) {
  const lines = [
    `Hi ${bizName}, I just rated my visit ${rating}/5 ${"★".repeat(rating)}.`,
    comment ? `What went wrong: ${comment}` : "I wasn't happy with my visit.",
    name ? `– ${name}` : "",
  ].filter(Boolean);
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(lines.join("\n"))}`;
}

/** wa.me link to the business with a ready-made message (e.g. the AI-written feedback). */
export function waMessageLink(phone: string, text: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
