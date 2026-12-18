// ─────────────────────────────────────────────────────────────
// ALL SITE TEXT LIVES HERE. Swap the placeholders for your own
// brand name, products, prices and copy.
// Plans and add-ons are loaded from Neon (see db/seed.sql);
// the values in FALLBACK_PLANS are only used when no DB is set.
// ─────────────────────────────────────────────────────────────

export const brand = {
  name: "BizGlobal",
  tagline: "Growth tools for local business",
  footerBlurb:
    "Simple, affordable tools that help cafés, salons, clinics, gyms and shops win more customers.",
  city: "Your City",
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "919999999999",
  whatsappPrefill: "Hi! I'd like to know more about your growth tools.",
  agencyName: "BizGlobal Agency",
  agencyUrl: "#",
  email: "hello@example.com",
  dashboardUrl: process.env.NEXT_PUBLIC_DASHBOARD_URL || "",
  currency: "₹",
};

export const waLink = (text = brand.whatsappPrefill) =>
  `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(text)}`;

export type Product = {
  slug: string;
  name: string;
  short: string;
  priceFrom: number;
  priceNote?: string;
  icon: string; // text fallback when there's no logo image
  logo?: string; // product logo image in /public/icons
  tint: string; // card background
  accent: string; // icon background
  headline: string;
  bullets: string[];
  steps: { title: string; text: string }[];
};

export const products: Product[] = [
  {
    slug: "reviews",
    logo: "/icons/reviews.png",
    name: "Review & Feedback",
    short: "Happy guests leave a Google review. Unhappy ones tell you privately first.",
    priceFrom: 499,
    icon: "★",
    tint: "#fff5dc",
    accent: "#f2b233",
    headline: "Turn happy customers into 5-star Google reviews",
    bullets: [
      "A QR code at the counter that opens your review page in one tap",
      "A helper that suggests what to write, so customers finish the review",
      "Low ratings go to a private inbox so you can fix things quietly",
    ],
    steps: [
      { title: "Customer scans", text: "They scan the QR at your counter or on the bill." },
      { title: "They rate you", text: "4–5 stars go to Google. 1–3 stars come to you privately." },
      { title: "You grow", text: "More reviews push you up in local search results." },
    ],
  },
  {
    slug: "loyalty-card",
    logo: "/icons/loyalty-card.png",
    name: "Loyalty Card",
    short: "A digital stamp card that lives on the customer's phone and never gets lost.",
    priceFrom: 399,
    icon: "▣",
    tint: "#fde8e9",
    accent: "#e5484d",
    headline: "Bring customers back with a stamp card on their phone",
    bullets: [
      "Customers scan to collect a stamp on every visit",
      "Set your own rewards, like a free coffee after 9 stamps",
      "Automatic birthday and festival coupons",
    ],
    steps: [
      { title: "Scan to join", text: "No app to download. The card opens in the browser." },
      { title: "Collect stamps", text: "Staff add a stamp with one tap on every visit." },
      { title: "Redeem rewards", text: "The reward unlocks automatically when the card is full." },
    ],
  },
  {
    slug: "staff-attendance",
    logo: "/icons/staff-attendance.png",
    name: "Staff Attendance & Salary",
    short: "Staff check in with a PIN. Salaries are worked out for you.",
    priceFrom: 499,
    icon: "◷",
    tint: "#eaf6e1",
    accent: "#3e9b4f",
    headline: "Attendance and salary, done without a register",
    bullets: [
      "PIN check-in on a shop tablet or phone",
      "Late marks, leave and advances tracked automatically",
      "Salary slips calculated at the end of every month",
    ],
    steps: [
      { title: "Add your team", text: "Create staff profiles with salary and shift timings." },
      { title: "Daily check-in", text: "Each person enters their PIN when they arrive and leave." },
      { title: "Month-end slips", text: "Salaries are calculated with leave and advances." },
    ],
  },
  {
    slug: "qr-menu",
    logo: "/icons/qr-menu.png",
    name: "QR Menu",
    short: "Guests scan, order and you see it on the kitchen screen.",
    priceFrom: 499,
    priceNote: "up to 6 tables",
    icon: "▦",
    tint: "#e3f2fc",
    accent: "#2f6bc4",
    headline: "A QR menu that takes orders straight to your kitchen",
    bullets: [
      "A QR code for every table",
      "Orders appear on a live kitchen board",
      "Change prices or hide sold-out items instantly",
    ],
    steps: [
      { title: "Print table QRs", text: "We generate a QR for each table." },
      { title: "Guests order", text: "They browse the menu and order from their phone." },
      { title: "Kitchen sees it", text: "Orders show up live on the kitchen board." },
    ],
  },
];

export const steps = [
  { title: "Choose and pay online", text: "Pick a single tool or a plan and pay by UPI, card or netbanking." },
  { title: "We set it up with you", text: "Our team configures everything and trains your staff on a call." },
  { title: "Start using it", text: "Put up your QR codes and start seeing results the same week." },
];

export const restaurantApp = {
  title: "Your own food ordering app. Delivery handled.",
  text: "Take delivery and pickup orders on an app with your name on it. Pay 0% commission per order and let a delivery partner handle the riders.",
  priceFrom: 1499,
  bullets: [
    "Your brand, your menu, your customers",
    "0% commission on every order",
    "Delivery partner integration for riders",
    "Online payments and order tracking",
  ],
};

export const gaming = {
  title: "Run a gaming café? It has its own plans.",
  features: [
    { title: "Live station timers", text: "See which PC or console is free and how long each session has left." },
    { title: "Split bills", text: "Split a session bill between players the way your club does it." },
    { title: "Happy hours", text: "Set cheaper rates for quiet hours automatically." },
    { title: "Bills and snacks", text: "Add snacks and drinks to a session and print one bill." },
  ],
};

export const industries = [
  { slug: "restaurants", name: "Restaurants", pitch: "More reviews, repeat diners and orders from the table." },
  { slug: "cafes", name: "Cafés", pitch: "Stamp cards that turn first-timers into regulars." },
  { slug: "salons", name: "Salons & spas", pitch: "Rebook clients and reward loyal ones automatically." },
  { slug: "clinics", name: "Clinics & dentists", pitch: "Build trust with reviews and keep patient feedback private." },
  { slug: "gyms", name: "Gyms", pitch: "Track trainer attendance and win back members who stopped coming." },
  { slug: "retail-shops", name: "Retail shops", pitch: "Reward repeat buyers and get found on Google." },
];

export const faqs = [
  { q: "Can I buy just one product?", a: "Yes. Every tool works on its own. Buy one now and add more later from your dashboard." },
  { q: "Is there a contract?", a: "No. Pay monthly and cancel any month. Yearly plans get 2 months free." },
  { q: "Who sets it up?", a: "We do, with you, usually within 48 hours of payment. Training for your staff is included." },
  { q: "Do my customers need to download an app?", a: "No. Everything opens in the phone's browser after scanning a QR code." },
  { q: "How do WhatsApp messages work?", a: "Reminders and offers are sent from approved templates. Message credits are billed separately at cost." },
  { q: "How do I pay?", a: "UPI, debit or credit card, or netbanking through a secure payment gateway." },
  { q: "Is my data safe?", a: "Your data is stored encrypted, is never sold, and you can export or delete it any time." },
];

export const demoOptions = {
  products: [
    ...products.map((p) => p.name),
    "Restaurant app + delivery",
    "Gaming club software",
    "Not sure yet",
  ],
  formats: ["WhatsApp video call", "Phone call", "Google Meet", `Visit my shop (${brand.city})`],
  times: ["10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00"],
};

export type Plan = {
  slug: string;
  name: string;
  tagline: string;
  price_monthly: number;
  price_yearly: number;
  bought_separately: number;
  popular: boolean;
  includes: string[];
  features: string[];
};

export type Addon = {
  slug: string;
  icon: string;
  name: string;
  description: string;
  price_monthly: number;
};

export const FALLBACK_PLANS: Plan[] = [
  {
    slug: "basic", name: "Basic", tagline: "Reviews and loyalty, in one place",
    price_monthly: 1999, price_yearly: 19990, bought_separately: 997, popular: false,
    includes: ["Review & Feedback", "Loyalty Card"],
    features: ["Review QR and private feedback inbox", "Digital stamp card, rewards and coupons", "Daily alerts: birthdays and lost regulars", "Customer list with visits and spend", "Team logins with permissions"],
  },
  {
    slug: "growth", name: "Growth", tagline: "Run the shop and bring customers back",
    price_monthly: 4999, price_yearly: 49990, bought_separately: 1645, popular: true,
    includes: ["Review & Feedback", "Loyalty Card", "Staff Attendance"],
    features: ["Everything in Basic", "Staff attendance and salary slips", "Google profile keyword helper", "Monthly growth report"],
  },
  {
    slug: "pro", name: "Pro", tagline: "Every tool, for busy and multi-branch businesses",
    price_monthly: 9999, price_yearly: 99990, bought_separately: 2692, popular: false,
    includes: ["Review & Feedback", "Loyalty Card", "Staff Attendance", "QR Menu"],
    features: ["Everything in Growth", "QR menu and table orders (up to 6 tables)", "WhatsApp broadcasts", "Accounts and GST reports", "Up to 3 locations", "Priority support"],
  },
];

export const FALLBACK_ADDONS: Addon[] = [
  { slug: "reviews", icon: "⭐", name: "Review & Feedback", description: "Review QR, feedback page and private inbox", price_monthly: 499 },
  { slug: "loyalty", icon: "🎁", name: "Loyalty Card & coupons", description: "Stamp card, rewards and coupon codes", price_monthly: 399 },
  { slug: "alerts", icon: "💬", name: "Daily alerts & win-back lists", description: "Birthdays, lapsed regulars and offers ending, every morning", price_monthly: 99 },
  { slug: "broadcast", icon: "📣", name: "WhatsApp broadcasts", description: "Message a customer group in one click", price_monthly: 299 },
  { slug: "seo", icon: "🔎", name: "Keywords & SEO helper", description: "Google profile description, posts and FAQs written for you", price_monthly: 149 },
  { slug: "staff", icon: "🕘", name: "Staff Attendance & Salary", description: "PIN check-in, leave, advances and salary slips", price_monthly: 499 },
];

export const money = (n: number) => `${brand.currency}${n.toLocaleString("en-IN")}`;
