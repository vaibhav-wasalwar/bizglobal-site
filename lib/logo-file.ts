import { pickBrandColors } from "./logo-colors";

/* Browser-only helpers for the standee editor (uses canvas). */

const MAX_SIDE = 480;

/** Loads an image file, trims empty margins, scales it down and returns it as a small data URL plus its colours. */
export async function readLogo(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    const box = trimBox(ctx.getImageData(0, 0, c.width, c.height));
    const scale = Math.min(1, MAX_SIDE / Math.max(box.w, box.h));
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(box.w * scale)); out.height = Math.max(1, Math.round(box.h * scale));
    out.getContext("2d")!.drawImage(c, box.x, box.y, box.w, box.h, 0, 0, out.width, out.height);
    let data = out.toDataURL("image/png");
    if (data.length > 300_000) data = out.toDataURL("image/webp", 0.92);
    // Colours from a 64px copy: plenty for picking brand colours, and instant.
    const small = document.createElement("canvas");
    const k = 64 / Math.max(out.width, out.height);
    small.width = Math.max(1, Math.round(out.width * k)); small.height = Math.max(1, Math.round(out.height * k));
    const sctx = small.getContext("2d", { willReadFrequently: true })!;
    sctx.drawImage(out, 0, 0, small.width, small.height);
    return { data, colors: pickBrandColors(sctx.getImageData(0, 0, small.width, small.height).data, small.width) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Smallest box around the visible part of the logo (ignores transparent, white or solid-colour margins). */
function trimBox({ data, width, height }: ImageData) {
  // A logo on its own solid square (all four corners the same colour) is trimmed to the artwork inside it.
  const corner = (x: number, y: number) => (y * width + x) * 4;
  const cs = [corner(0, 0), corner(width - 1, 0), corner(0, height - 1), corner(width - 1, height - 1)];
  const bg = cs.every((i) => data[i + 3] > 250 && Math.abs(data[i] - data[cs[0]]) + Math.abs(data[i + 1] - data[cs[0] + 1]) + Math.abs(data[i + 2] - data[cs[0] + 2]) < 30)
    ? [data[cs[0]], data[cs[0] + 1], data[cs[0] + 2]] : null;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (data[i + 3] < 24 || (data[i] > 244 && data[i + 1] > 244 && data[i + 2] > 244)) continue;
    if (bg && Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) < 40) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return { x: 0, y: 0, w: width, h: height };
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * (bg ? 0.08 : 0.03));
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(width - 1, x1 + pad); y1 = Math.min(height - 1, y1 + pad);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
