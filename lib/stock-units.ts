// Inventory units, shared by the server and the forms. Stock is always kept in grams, millilitres or pieces.
export type Unit = "g" | "ml" | "pcs";
export const UNITS: Record<Unit, { big: string; bigSize: number; opts: { v: string; label: string; size: number }[] }> = {
  g: { big: "kg", bigSize: 1000, opts: [{ v: "kg", label: "kg", size: 1000 }, { v: "g", label: "g", size: 1 }] },
  ml: { big: "litre", bigSize: 1000, opts: [{ v: "l", label: "litre", size: 1000 }, { v: "ml", label: "ml", size: 1 }] },
  pcs: { big: "piece", bigSize: 1, opts: [{ v: "pcs", label: "pieces", size: 1 }] },
};
export const isUnit = (u: unknown): u is Unit => u === "g" || u === "ml" || u === "pcs";

const num = (v: number, d: number) => v.toLocaleString("en-IN", { maximumFractionDigits: d });
/** 1500 g → "1.5 kg", 150 g → "150 g", 1 pcs → "1 piece". */
export function showQty(q: number, unit: Unit) {
  const a = Math.abs(q), s = q < 0 ? "−" : "";
  if (unit === "pcs") return `${s}${num(a, 2)} ${a === 1 ? "piece" : "pieces"}`;
  if (a >= 1000) return `${s}${num(a / 1000, 3)} ${unit === "g" ? "kg" : "L"}`;
  return `${s}${num(a, 1)} ${unit}`;
}
/** "2.5" + "kg" → 2500, or null when the number or the unit is wrong for this item. */
export function toBase(value: unknown, opt: unknown, unit: Unit): number | null {
  const o = UNITS[unit].opts.find((x) => x.v === opt);
  const v = typeof value === "number" ? value : String(value ?? "").trim() === "" ? NaN : Number(value);
  if (!o || !Number.isFinite(v) || v < 0) return null;
  const q = Math.round(v * o.size * 1000) / 1000;
  return q > 1e9 ? null : q;
}
/** How many dishes one kg / litre / piece makes: "1 kg = about 6 dishes". */
export function makesLabel(perDish: number, unit: Unit) {
  if (!(perDish > 0)) return "";
  const big = UNITS[unit].bigSize, n = big / perDish, name = UNITS[unit].big;
  if (n < 1) return `${num(perDish / big, 2)} ${name === "kg" ? "kg" : `${name}s`} for 1 dish`;
  const whole = Math.floor(n + 1e-6);
  return `1 ${name} = ${Math.abs(n - whole) > 0.01 ? "about " : ""}${num(whole, 0)} ${whole === 1 ? "dish" : "dishes"}`;
}
/** Hours → what the shelf-life boxes show. */
export const lifeParts = (h: number | null) => (h == null ? { n: "", u: "days" } : h % 24 === 0 ? { n: String(h / 24), u: "days" } : { n: String(h), u: "hours" });
/** Shelf life boxes → hours. null = doesn't expire, undefined = not a usable number. */
export function lifeHours(n: unknown, u: unknown): number | null | undefined {
  const s = String(n ?? "").trim();
  if (!s) return null;
  const h = Math.round(Number(s) * (u === "hours" ? 1 : 24));
  return h >= 1 && h <= 24 * 3650 ? h : undefined;
}
export const lifeLabel = (h: number | null) => {
  if (h == null) return "Doesn't expire";
  const p = lifeParts(h);
  return `${p.n} ${p.n === "1" ? p.u.slice(0, -1) : p.u}`;
};
/** "in 5 hours", "in 3 days", "40 minutes ago". */
export function fromNow(ms: number) {
  const a = Math.abs(ms), m = Math.round(a / 60e3), h = Math.floor(a / 3600e3), d = Math.floor(a / 864e5);
  const t = m < 60 ? `${m} ${m === 1 ? "minute" : "minutes"}` : h < 48 ? `${h} ${h === 1 ? "hour" : "hours"}` : `${d} days`;
  return ms >= 0 ? `in ${t}` : `${t} ago`;
}
