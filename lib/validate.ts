export function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
export const phoneOk = (p: string) => /^[0-9+ \-]{8,20}$/.test(p);
