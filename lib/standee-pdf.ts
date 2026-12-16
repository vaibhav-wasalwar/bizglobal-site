import type { StandeeSize } from "./standee";

/** Card size in mm and how they tile on an A4 sheet, matching the print layout. */
const LAYOUT: Record<StandeeSize, { landscape: boolean; w: number; h: number; cols: number; rows: number }> = {
  a6: { landscape: false, w: 105, h: 148.5, cols: 2, rows: 2 },
  a5: { landscape: true, w: 148.5, h: 210, cols: 2, rows: 1 },
  a4: { landscape: false, w: 210, h: 297, cols: 1, rows: 1 },
};
const DPI = 250; // sharp enough for QR codes and text, keeps the file small

/**
 * Turns the standees on the page into an A4 PDF (browser only). Each card is captured as an image
 * at print resolution and placed at its real size, with light cut lines between cards.
 */
export async function standeePdf(cards: HTMLElement[], size: StandeeSize): Promise<Blob> {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  const L = LAYOUT[size];
  const pdf = new jsPDF({ orientation: L.landscape ? "landscape" : "portrait", unit: "mm", format: "a4", compress: true });
  const perPage = L.cols * L.rows;
  const px = Math.round((L.w / 25.4) * DPI);
  for (let i = 0; i < cards.length; i++) {
    if (i && i % perPage === 0) pdf.addPage("a4", L.landscape ? "landscape" : "portrait");
    const el = cards[i];
    const img = await toJpeg(el, {
      quality: 0.93, pixelRatio: px / el.offsetWidth, cacheBust: false,
      style: { borderRadius: "0", boxShadow: "none", margin: "0" },
    });
    const slot = i % perPage, x = (slot % L.cols) * L.w, y = Math.floor(slot / L.cols) * L.h;
    pdf.addImage(img, "JPEG", x, y, L.w, L.h, undefined, "FAST");
    if (slot === perPage - 1 || i === cards.length - 1) cutLines(pdf, L, Math.min(perPage, slot + 1));
  }
  return pdf.output("blob");
}

function cutLines(pdf: import("jspdf").jsPDF, L: (typeof LAYOUT)[StandeeSize], used: number) {
  if (used < 2 && L.cols * L.rows < 2) return;
  pdf.setDrawColor(190); pdf.setLineWidth(0.2); pdf.setLineDashPattern([2, 2], 0);
  for (let c = 1; c < L.cols; c++) pdf.line(c * L.w, 0, c * L.w, L.rows * L.h);
  for (let r = 1; r < L.rows; r++) pdf.line(0, r * L.h, L.cols * L.w, r * L.h);
  pdf.setLineDashPattern([], 0);
}
