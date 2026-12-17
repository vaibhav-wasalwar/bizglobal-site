/**
 * Checks the quality of a document a staff member is about to send: is it clear, bright enough and big enough, and for a photo, is the face fully in the picture.
 * Runs only in the person's own browser. Nothing is sent anywhere, no text is read and nothing is kept. The helper files are in /public/doc-check.
 */
export const isFaceDoc = (name: string) => /photo(?!\s*-?copy)|selfie|picture/i.test(name);
export const FACE_MIN = 0.9; // share of the face that must be in the picture

type Gray = { g: Float32Array; w: number; h: number };
export type Quality = { sharp: number; filled: number; bright: number; range: number };

function gray(c: HTMLCanvasElement | HTMLImageElement | ImageBitmap, sw: number, sh: number, long: number, sx = 0, sy = 0): Gray {
  const k = Math.min(1, long / Math.max(sw, sh)), w = Math.max(8, Math.round(sw * k)), h = Math.max(8, Math.round(sh * k));
  const t = document.createElement("canvas"); t.width = w; t.height = h;
  const x = t.getContext("2d", { willReadFrequently: true })!; x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = "high"; x.drawImage(c, sx, sy, sw, sh, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  return { g, w, h };
}

/** sharp = how suddenly light turns to dark at edges (a crisp edge is high, a smeared one low), whatever the contrast. filled = share of the picture with something on it. */
export function quality({ g, w, h }: Gray, size = 32): Quality {
  // Light smoothing first, so camera grain doesn't count as sharp edges.
  const s = new Float32Array(g.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = x + i, b = y + j; if (a >= 0 && b >= 0 && a < w && b < h) { t += g[b * w + a]; n++; } } s[y * w + x] = t / n; }
  const tiles: { r: number; e: number }[] = []; let all = 0;
  for (let ty = 0; ty + size <= h; ty += size) for (let tx = 0; tx + size <= w; tx += size) {
    let lo = 255, hi = 0, e = 0; all++;
    for (let y = ty; y < ty + size; y++) for (let x = tx; x < tx + size; x++) {
      const v = s[y * w + x]; if (v < lo) lo = v; if (v > hi) hi = v;
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) { const m = Math.hypot(s[y * w + x + 1] - s[y * w + x - 1], s[(y + 1) * w + x] - s[(y - 1) * w + x]) / 2; if (m > e) e = m; }
    }
    if (hi - lo > 30) tiles.push({ r: hi - lo, e: e / (hi - lo) });
  }
  tiles.sort((a, b) => b.r - a.r);
  const top = tiles.slice(0, Math.max(1, Math.ceil(tiles.length / 2))).map((t) => t.e).sort((a, b) => a - b);
  const hist = [...g].sort((a, b) => a - b), at = (p: number) => hist[Math.floor(p * (hist.length - 1))];
  return { sharp: tiles.length ? top[Math.floor(top.length / 2)] : 0, filled: all ? tiles.length / all : 0, bright: at(0.9), range: at(0.97) - at(0.03) };
}

const files = "/doc-check/";
/* eslint-disable @typescript-eslint/no-explicit-any */
let faceLib: Promise<any> | null = null, pdfLib: Promise<any> | null = null;
const load = (f: string) => import(/* webpackIgnore: true */ /* turbopackIgnore: true */ files + f);
export const loadFaces = () => (faceLib ??= load("face-api.esm.js").then(async (m) => { if (!(await m.tf.setBackend("webgl").catch(() => false))) await m.tf.setBackend("cpu"); await m.tf.ready(); await m.nets.tinyFaceDetector.loadFromUri(files); await m.nets.faceLandmark68TinyNet.loadFromUri(files); return m; }).catch((e) => { faceLib = null; throw e; }));
const pdfs = () => (pdfLib ??= load("pdf.min.mjs").then((m) => { m.GlobalWorkerOptions.workerSrc = files + "pdf.worker.min.mjs"; return m; }).catch((e) => { pdfLib = null; throw e; }));

async function firstPage(f: File): Promise<HTMLCanvasElement> {
  const doc = await (await pdfs()).getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise;
  const page = await doc.getPage(1), v = page.getViewport({ scale: 1 }), c = document.createElement("canvas"), view = page.getViewport({ scale: 1400 / Math.max(v.width, v.height) });
  c.width = Math.round(view.width); c.height = Math.round(view.height);
  await page.render({ canvasContext: c.getContext("2d")!, canvas: c, viewport: view }).promise;
  doc.destroy?.();
  return c;
}
async function picture(f: File): Promise<HTMLImageElement> {
  const i = new Image(), u = URL.createObjectURL(f);
  try { i.src = u; await i.decode(); return i; } finally { URL.revokeObjectURL(u); }
}

export type Found = { count: number; inside: number; turned: number; size: number; cx: number; cy: number; q: Quality | null };
/** Looks for faces. The picture gets a plain border first, so a face that runs off the edge is still found and can be measured. quick = for the live camera. cx, cy = middle of the face, 0 to 1. */
export async function findFace(img: HTMLCanvasElement | HTMLImageElement, w: number, h: number, quick = false): Promise<Found> {
  const m = await loadFaces(), k = Math.min(1, (quick ? 560 : 900) / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k), pad = Math.round(Math.max(W, H) * 0.2);
  const c = document.createElement("canvas"); c.width = W + pad * 2; c.height = H + pad * 2;
  const x = c.getContext("2d")!; x.fillStyle = "#888"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, pad, pad, W, H);
  const all: any[] = await m.detectAllFaces(c, new m.TinyFaceDetectorOptions({ inputSize: quick ? 320 : 512, scoreThreshold: 0.5 })).withFaceLandmarks(true);
  const area = (r: any) => r.detection.box.width * r.detection.box.height, list = all.sort((a, b) => area(b) - area(a));
  if (!list.length) return { count: 0, inside: 0, turned: 0, size: 0, cx: 0, cy: 0, q: quality(gray(img, w, h, 900)) };
  const big = list[0], b = big.detection.box, p: { x: number; y: number }[] = big.landmarks.positions;
  // The face = the box around the jaw line and eyebrows, a little higher for the forehead.
  const xs = p.map((a) => a.x), ys = p.map((a) => a.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys), y0 = Math.min(...ys) - (y1 - Math.min(...ys)) * 0.15;
  const ix = Math.max(0, Math.min(x1, pad + W) - Math.max(x0, pad)), iy = Math.max(0, Math.min(y1, pad + H) - Math.max(y0, pad));
  const nose = p[30].x, left = nose - p[0].x, right = p[16].x - nose;
  return {
    count: list.filter((r) => area(r) > area(big) * 0.25).length, inside: (ix * iy) / ((x1 - x0) * (y1 - y0) || 1), turned: Math.max(left, right) / Math.max(1, Math.min(left, right)), size: (x1 - x0) / k, cx: ((x0 + x1) / 2 - pad) / W, cy: ((y0 + y1) / 2 - pad) / H,
    q: quality(gray(c, Math.max(8, b.width), Math.max(8, b.height), 256, Math.max(0, b.x), Math.max(0, b.y)), 16),
  };
}

export const LIMIT = { docSharp: 0.15, faceSharp: 0.1 };
export function docProblem(q: Quality, w: number, h: number, pdf: boolean): string {
  if (!pdf && (Math.max(w, h) < 600 || Math.min(w, h) < 350)) return "The picture is too small to read. Take the photo with your camera instead of a screenshot.";
  if (q.bright < 80) return "The picture is too dark. Take it again in good light.";
  if (q.range < 45 || q.filled < 0.03) return pdf ? "This PDF looks empty or too faint to read. Choose another file." : "We can't see any writing. Keep the whole document in the picture, without light shining on it.";
  if (q.sharp < LIMIT.docSharp) return "The picture is blurry. Hold the phone still, tap the document to focus and take it again.";
  return "";
}
export function faceProblem(f: Found): string {
  if (!f.count && f.q && f.q.bright < 60) return "The photo is too dark. Take it facing the light.";
  if (!f.count && f.q && f.q.filled > 0.02 && f.q.sharp < LIMIT.faceSharp) return "The photo is blurry. Hold the phone still and take it again.";
  if (!f.count) return "We can't see a face. Look at the camera in good light, without a mask, cap or sunglasses.";
  if (f.count > 1) return "There is more than one face in the photo. Send a photo of only you.";
  if (f.inside < FACE_MIN) return "Your full face is not in the photo. Move back a little so it shows from forehead to chin.";
  if (f.turned > 3) return "Your face is turned away. Look straight at the camera.";
  if (f.size < 70) return "Your face is too small in the photo. Come closer to the camera.";
  if (f.q && f.q.bright < 50) return "The photo is too dark. Take it facing the light.";
  if (f.q && f.q.sharp < LIMIT.faceSharp) return "The photo is blurry. Hold the phone still and take it again.";
  return "";
}

/** What is wrong with the file, in words for the staff member. Empty = it is fine. Throws when the check itself couldn't run. */
export async function checkFile(name: string, f: File): Promise<string> {
  const pdf = f.type === "application/pdf";
  let img: HTMLCanvasElement | HTMLImageElement;
  if (pdf) {
    await pdfs();
    try { img = await firstPage(f); } catch (e) { return (e as Error)?.name === "PasswordException" ? "This PDF has a password. Send one without a password." : "This PDF can't be opened. Choose another file."; }
  } else {
    try { img = await picture(f); } catch { return "This photo can't be opened. Choose another one."; }
  }
  const w = img instanceof HTMLImageElement ? img.naturalWidth : img.width, h = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  return isFaceDoc(name) ? faceProblem(await findFace(img, w, h)) : docProblem(quality(gray(img, w, h, 1200)), w, h, pdf);
}
