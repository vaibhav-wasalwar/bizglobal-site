/** Dish details shown on the guest menu. Used in the browser and on the server. */
export type Jain = "" | "yes" | "option" | "no";

export const SPICE = ["Not spicy", "Mild", "Medium spicy", "Very spicy"] as const;
export const JAIN: Record<Exclude<Jain, "">, string> = { yes: "Jain", option: "Jain on request", no: "Not Jain" };

export const toSpice = (v: unknown) => Math.max(0, Math.min(3, Math.floor(Number(v)) || 0));
export const toJain = (v: unknown): Jain => (v === "yes" || v === "option" || v === "no" ? v : "");

/* Spreadsheet cells. Return null when the text isn't understood. */
export const spiceFromText = (s: string) => {
  const t = s.trim().toLowerCase();
  if (/^(|0|no|none|not spicy)$/.test(t)) return 0;
  if (/^(1|mild|low)$/.test(t)) return 1;
  if (/^(2|medium|medium spicy|yes)$/.test(t)) return 2;
  if (/^(3|hot|high|very spicy|spicy)$/.test(t)) return 3;
  return null;
};
export const jainFromText = (s: string): Jain | null => {
  const t = s.trim().toLowerCase();
  if (t === "") return "";
  if (/^(y|yes|jain)$/.test(t)) return "yes";
  if (/^(n|no|not jain)$/.test(t)) return "no";
  if (/^(on request|option|jain on request)$/.test(t)) return "option";
  return null;
};
export const spiceText = (n: unknown) => ["No", "Mild", "Medium", "Hot"][toSpice(n)];
export const jainText = (j: unknown) => ({ "": "", yes: "Yes", no: "No", option: "On request" })[toJain(j)];
