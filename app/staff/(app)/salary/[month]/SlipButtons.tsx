"use client";
import { useEffect, useState } from "react";
import PIcon from "@/components/PIcon";

type Slip = { business: string; name: string; role: string; month: string; lines: [string, string][]; count: string; amount: string; paidOn: string };
// The PDF's built-in font has no ₹ sign or long minus.
const plain = (s: string) => s.replace(/₹/g, "Rs. ").replace(/−/g, "-").replace(/·/g, "-");
const latin = (s: string) => /^[\x20-\xff]*$/.test(s);

async function makePdf(s: Slip): Promise<File> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a5" });
  let y = 20;
  const text = (t: string, x: number, o: { bold?: boolean; size?: number; right?: boolean; grey?: boolean } = {}) => {
    pdf.setFont("helvetica", o.bold ? "bold" : "normal"); pdf.setFontSize(o.size ?? 11); pdf.setTextColor(o.grey ? 95 : 18);
    if (latin(t)) { pdf.text(t, x, y, { align: o.right ? "right" : "left", maxWidth: 80 }); return; }
    // Names in Hindi or Marathi: drawn as a picture, because the PDF font can't write them.
    const c = document.createElement("canvas"), k = c.getContext("2d")!, px = 64, font = `${o.bold ? 700 : 400} ${px}px sans-serif`;
    k.font = font; c.width = Math.ceil(k.measureText(t).width) + 4; c.height = px * 1.6; k.font = font; k.fillStyle = o.grey ? "#5f5f5f" : "#121212"; k.fillText(t, 0, px * 1.1);
    const mm = ((o.size ?? 11) * 0.3528) / px, w = Math.min(80, c.width * mm), h = (c.height * w) / c.width;
    pdf.addImage(c.toDataURL("image/png"), "PNG", o.right ? x - w : x, y - h * 0.69, w, h);
  };
  const line = () => { pdf.setDrawColor(18); pdf.setLineWidth(0.5); pdf.line(16, y, 132, y); };
  text(s.business, 16, { bold: true, size: 16 }); text(s.month, 132, { bold: true, size: 12, right: true });
  y += 6; text("Salary slip", 16, { grey: true }); y += 5; line(); y += 9;
  for (const [a, b] of [["Name", s.name], ...(s.role ? [["Role", s.role]] : []), ...s.lines]) { text(a, 16, { grey: true }); text(plain(b), 132, { bold: true, right: true }); y += 8; }
  y -= 1; line(); y += 9;
  text("Amount paid", 16, { bold: true, size: 13 }); text(plain(s.amount), 132, { bold: true, size: 15, right: true });
  y += 8; text(`Paid on ${plain(s.paidOn)}`, 16, { grey: true, size: 10 }); y += 6; text(plain(s.count), 16, { grey: true, size: 10 });
  return new File([pdf.output("blob")], `Salary slip ${s.month}.pdf`, { type: "application/pdf" });
}

export default function SlipButtons(s: Slip) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [canShare, setCanShare] = useState(false);
  useEffect(() => { try { setCanShare(!!navigator.canShare?.({ files: [new File(["x"], "a.pdf", { type: "application/pdf" })] })); } catch { /* not supported */ } }, []);
  async function run(share: boolean) {
    setBusy(true); setErr("");
    try {
      const file = await makePdf(s);
      if (share) await navigator.share({ files: [file], title: file.name });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    } catch (e) { if ((e as Error).name !== "AbortError") setErr("Couldn't make the PDF. Please try again."); }
    finally { setBusy(false); }
  }
  return (
    <>
      <div className={canShare ? "sa-two" : ""}>{canShare && <button className="sa-btn w" disabled={busy} onClick={() => run(true)}>Share</button>}
        <button className="sa-btn pri w" disabled={busy} onClick={() => run(false)}><PIcon name="dl" /> {busy ? "Making PDF…" : "Download PDF"}</button></div>
      {err && <p className="sa-note bad" role="alert">{err}</p>}
    </>
  );
}
