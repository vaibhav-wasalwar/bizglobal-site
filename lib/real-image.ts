import { sniffDoc } from "./staff";

/** True when a data URL really holds the PNG, JPG or WebP it says it is (checked from the file's first bytes, not its label). */
export function realImage(dataUrl: string) {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  return !!m && sniffDoc(Buffer.from(m[2].slice(0, 64), "base64"))?.mime === m[1];
}
