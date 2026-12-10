const SEEDS: [RegExp, string[]][] = [
  [/salon|spa|beauty|parlou?r/i, ["hair salon", "haircut", "hair spa", "hair colour", "keratin treatment", "facial", "bridal makeup", "unisex salon", "beard trim", "manicure pedicure"]],
  [/restaurant|cafe|café|food|bakery|dhaba|kitchen|bar/i, ["restaurant", "family restaurant", "cafe", "best biryani", "veg restaurant", "home delivery", "breakfast", "coffee shop", "dinner", "party hall"]],
  [/clinic|doctor|dental|hospital|physio/i, ["clinic", "doctor near me", "dental clinic", "skin specialist", "child specialist", "physiotherapy", "health check up", "general physician", "dentist", "eye clinic"]],
  [/gym|fitness|yoga|zumba/i, ["gym", "fitness centre", "personal trainer", "yoga classes", "weight loss", "zumba classes", "crossfit", "ladies gym", "strength training", "gym membership"]],
  [/gam|play|arcade|esport/i, ["gaming zone", "gaming cafe", "ps5 gaming", "vr games", "birthday party venue", "arcade", "pc gaming", "bowling", "kids play area", "esports"]],
];
const RETAIL = ["shop", "store", "best prices", "home delivery", "near me", "wholesale", "offers", "new arrivals", "gift shop", "open now"];

export function seedKeywords(category: string, city: string) {
  const list = SEEDS.find(([re]) => re.test(category))?.[1] ?? RETAIL;
  const c = city.trim().toLowerCase();
  return c ? list.flatMap((k) => [k, `${k} in ${c}`]) : list;
}

type Biz = { name: string; city: string; phone: string; address: string; category: string; description: string };

/** Ready-to-copy text for Google Business Profile, built from your details and keywords. */
export function generate(kind: string, b: Biz, keywords: string[], topic: string) {
  const kw = keywords.slice(0, 3);
  const what = b.category || "our place";
  const where = b.city ? ` in ${b.city}` : "";
  if (kind === "google_post") {
    const t = topic.trim();
    return `${t ? `${t} at ${b.name}! ` : `Visit ${b.name} this week! `}Looking for ${kw[0] || what}${where}? We've got you covered${kw[1] ? ` with ${kw[1]}` : ""}${kw[2] ? ` and ${kw[2]}` : ""}, served with a smile. ${b.phone ? `Call ${b.phone} or walk in today.` : "Walk in today."}`;
  }
  if (kind === "faq") {
    return [
      `Q: Where is ${b.name}?\nA: ${b.address ? `We're at ${b.address}${where}.` : `We're${where || " nearby"}. Tap Directions on our Google profile.`}`,
      `Q: What does ${b.name} offer?\nA: ${kw.length ? `We're known for ${kw.join(", ")}.` : `Everything you'd expect from a great ${what}.`}`,
      `Q: Do I need to book in advance?\nA: Walk-ins are welcome. ${b.phone ? `To be sure of a slot, call ${b.phone}.` : "For busy days, call ahead."}`,
      `Q: Do you have a loyalty programme?\nA: Yes! Share your mobile number when you pay and collect stamps towards a free reward.`,
      `Q: How can I pay?\nA: Cash, UPI and cards are all accepted.`,
    ].join("\n\n");
  }
  const article = b.category ? `${/^[aeiou]/i.test(b.category) ? "an" : "a"} ${b.category}` : "a local favourite";
  const d = `${b.name} is ${article}${where}${kw.length ? ` known for ${kw.join(", ")}` : ""}. We focus on friendly service, fair prices and a great experience every visit. Regulars earn rewards with our loyalty card, and we'd love to hear what you think, so leave us a review after your visit.${topic.trim() ? ` ${topic.trim()}.` : ""}`;
  return d.slice(0, 700);
}
