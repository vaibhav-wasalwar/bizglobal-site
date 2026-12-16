import { mix, rgbToHex, type LogoPlate } from "./standee";

/**
 * Picks standee colours from a logo's pixels (RGBA, as canvas getImageData gives them).
 * Works on a small copy of the logo (e.g. 64×64), so it is instant in the browser.
 *
 * - The main background is the logo's strongest brand colour; for a mostly-black logo with a
 *   colour highlight (black text + yellow mark) it is the dark tone, with the colour as accent.
 * - The accent is a second, clearly different brand colour, or a tint of the main one.
 * - Logos with no colour at all fall back to charcoal + gold, which suits any brand.
 * - plate says whether the logo needs a white card (dark logo) or a dark card (white logo).
 * - A logo with its own solid background (e.g. a black square) becomes the standee background,
 *   so the logo blends straight in with no card.
 */
export function pickBrandColors(px: Uint8ClampedArray | number[], width: number): { primary: string; accent: string; plate: LogoPlate } {
  type Bin = { n: number; r: number; g: number; b: number };
  const bins = new Map<number, Bin>();
  const box = solidBackground(px, width);
  let opaque = 0, clear = 0, light = 0, dark = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
    const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
    if (a < 128) { clear++; continue; }
    if (box && Math.abs(r - box[0]) + Math.abs(g - box[1]) + Math.abs(b - box[2]) < 40) continue;
    opaque++;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 510;
    if (l > 0.92 || (l > 0.85 && max - min < 25)) { light++; continue; } // paper / white background
    if (l < 0.16 || (l < 0.25 && max - min < 20)) dark++;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bin = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bin.n++; bin.r += r; bin.g += g; bin.b += b;
    bins.set(key, bin);
  }
  const ink = opaque - light; // pixels that are actually "logo"
  const colors = [...bins.values()].map((x) => {
    const [r, g, b] = [x.r / x.n, x.g / x.n, x.b / x.n];
    return { n: x.n, r, g, b, ...hsl(r, g, b) };
  });
  // Group similar shades (anti-aliased edges, gradients) into one colour.
  const chroma: { n: number; r: number; g: number; b: number; h: number; s: number; l: number }[] = [];
  for (const c of colors.filter((c) => c.s > 0.3 && c.l > 0.14 && c.l < 0.86).sort((a, b) => b.n - a.n)) {
    const near = chroma.find((g) => hueGap(g.h, c.h) < 22 && Math.abs(g.l - c.l) < 0.25);
    if (near) near.n += c.n; else chroma.push({ ...c });
  }
  chroma.sort((a, b) => b.n - a.n);
  const main = chroma.find((c) => c.n >= Math.max(3, ink * 0.04));
  const darkTone = darkest(colors);
  // White (or very light) logo on a transparent background: it needs a dark card.
  const whiteLogo = clear > opaque * 0.3 && light > opaque * 0.6;
  const plate: LogoPlate = box ? "none" : whiteLogo ? "dark" : "light";

  if (box) {
    const bg = rgbToHex(box[0], box[1], box[2]);
    const acc = main ? rgbToHex(main.r, main.g, main.b) : light > ink * 0.2 ? "#ffffff" : "#f2b233";
    return { primary: bg, accent: acc, plate };
  }
  if (!main) {
    // Black / grey / white logo: keep it classy.
    return { primary: dark > ink * 0.2 && darkTone ? softenBlack(darkTone) : "#1f2937", accent: "#f2b233", plate };
  }
  const mainHex = rgbToHex(main.r, main.g, main.b);
  if (darkTone && dark > main.n * 1.5) {
    // Mostly dark logo with a colour highlight: dark standee, brand colour as accent.
    return { primary: softenBlack(darkTone), accent: mainHex, plate };
  }
  const second = chroma.find((c) => c !== main && c.n >= Math.max(3, ink * 0.03) && hueGap(c.h, main.h) > 35);
  if (second) return { primary: mainHex, accent: rgbToHex(second.r, second.g, second.b), plate };
  if (darkTone && dark >= ink * 0.08) return { primary: mainHex, accent: softenBlack(darkTone), plate };
  // Single-colour logo: a pale tint of it reads well as the button colour.
  return { primary: mainHex, accent: main.l > 0.6 ? mix(mainHex, "#000000", 0.65) : mix(mainHex, "#ffffff", 0.86), plate };
}

function hsl(r: number, g: number, b: number) {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z), min = Math.min(x, y, z), l = (max + min) / 2, d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === x ? ((y - z) / d) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  h *= 60; if (h < 0) h += 360;
  return { h, s, l };
}
/** The logo's own solid background colour, if all four corners share one non-white opaque colour. */
function solidBackground(px: Uint8ClampedArray | number[], w: number): [number, number, number] | null {
  const h = Math.floor(px.length / 4 / w);
  if (w < 4 || h < 4) return null;
  const at = (x: number, y: number) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; };
  const cs = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
  if (cs.some((c) => c[3] < 250)) return null;
  const [r, g, b] = cs[0];
  if (cs.some((c) => Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b) > 30)) return null;
  if (r > 235 && g > 235 && b > 235) return null; // plain white paper: not a brand background
  return [r, g, b];
}
const hueGap = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
function darkest(cs: { n: number; r: number; g: number; b: number; l: number }[]) {
  const d = cs.filter((c) => c.l < 0.25).sort((a, b) => b.n - a.n)[0];
  return d ? rgbToHex(d.r, d.g, d.b) : null;
}
/** Pure black prints flat; lift it a touch so the standee looks rich, keeping its tint. */
const softenBlack = (hex: string) => mix(hex, "#2a2f3a", 0.35);
