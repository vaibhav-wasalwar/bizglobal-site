/**
 * QR standee design: one generic template, coloured from the business's own logo.
 * Shared by the editor (browser) and the print pages (server), so nothing here touches the DB.
 */

export type StandeeKind = "menu" | "review";
export type LogoPlate = "light" | "dark" | "none";

export type StandeeSettings = {
  primary: string;     // background of the standee
  accent: string;      // call-to-action pill, scan frame and decorations
  plate: LogoPlate;    // what the logo sits on: white card, dark card, or straight on the background
  auto: boolean;       // colours follow the logo (true) or were picked by hand
  show_name: boolean;  // print the business name under the logo (turn off when the logo already has it)
  tagline: string;
  cta_menu: string;
  cta_review: string;
  menu_logo: boolean;  // show the logo on the guest menu (/m/<slug>)
};

export const STANDEE_DEFAULTS: StandeeSettings = {
  primary: "#1f2937", accent: "#f2b233", plate: "light", auto: true, show_name: true, tagline: "",
  cta_menu: "SCAN ME TO OPEN MENU", cta_review: "SCAN TO REVIEW US", menu_logo: true,
};

export const STANDEE_SIZES = {
  a6: { label: "Small table card (A6, 4 per A4 sheet)", perPage: 4 },
  a5: { label: "Table standee (A5, 2 per A4 sheet)", perPage: 2 },
  a4: { label: "Counter poster (A4, 1 per sheet)", perPage: 1 },
} as const;
export type StandeeSize = keyof typeof STANDEE_SIZES;
export const standeeSize = (v: unknown): StandeeSize => (typeof v === "string" && v in STANDEE_SIZES ? (v as StandeeSize) : "a6");

const HEX = /^#[0-9a-f]{6}$/i;
const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Fills in anything missing or invalid, so old or partial rows always render. */
export function normalizeStandee(raw: unknown): StandeeSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const color = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : d);
  return {
    primary: color(r.primary, STANDEE_DEFAULTS.primary),
    accent: color(r.accent, STANDEE_DEFAULTS.accent),
    plate: r.plate === "dark" || r.plate === "none" ? r.plate : "light",
    auto: r.auto !== false,
    show_name: r.show_name !== false,
    tagline: clip(r.tagline, 80),
    cta_menu: clip(r.cta_menu, 40) || STANDEE_DEFAULTS.cta_menu,
    cta_review: clip(r.cta_review, 40) || STANDEE_DEFAULTS.cta_review,
    menu_logo: r.menu_logo !== false,
  };
}

/* ---------- colour helpers ---------- */

export const hexToRgb = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgbToHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** Black or white text, whichever reads better on this colour. */
export const inkOn = (bg: string) => (contrast(bg, "#ffffff") >= contrast(bg, "#14161c") ? "#ffffff" : "#14161c");
/** Mix two colours; t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number) {
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}

/** Everything the template needs, worked out from the two brand colours so any pair stays readable. */
export function standeePalette(s: Pick<StandeeSettings, "primary" | "accent">) {
  const bg = s.primary;
  const ink = inkOn(bg);
  // The accent must stand out from the background; if it doesn't, push it to white or near-black.
  let accent = s.accent;
  if (contrast(accent, bg) < 1.7) accent = ink === "#ffffff" ? mix(accent, "#ffffff", 0.75) : mix(accent, "#14161c", 0.7);
  return {
    bg, ink, accent, accentInk: inkOn(accent),
    soft: ink === "#ffffff" ? "rgba(255,255,255,.78)" : "rgba(20,22,28,.72)",
    deep: mix(bg, "#000000", 0.28),
  };
}
