"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import PIcon from "@/components/PIcon";
import { Sheet } from "../../ui";

export type Doc = { type: number; name: string; required: boolean; id: string; check: string; note: string; added: string };
const MAX = 4 * 1024 * 1024;

/** Phone photos are often bigger than 4 MB: make them smaller here, still sharp enough to read. */
async function shrink(f: File): Promise<File> {
  if (!f.type.startsWith("image/")) return f;
  try {
    const b = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, 2200 / Math.max(b.width, b.height));
    if (k === 1 && f.size <= MAX && /jpeg|png|webp/.test(f.type)) return f;
    const c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.86));
    return out ? new File([out], "photo.jpg", { type: "image/jpeg" }) : f;
  } catch { return f; }
}

export default function Docs({ docs }: { docs: Doc[] }) {
  const router = useRouter();
  const [pick, setPick] = useState<Doc | null>(null), [file, setFile] = useState<File | null>(null), [url, setUrl] = useState("");
  const [big, setBig] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [toast, setToast] = useState("");
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 4000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!file) { setUrl(""); return; } const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  const close = () => { if (busy) return; setPick(null); setFile(null); setBig(0); setErr(""); };

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setErr("");
    const s = await shrink(f);
    if (s.size > MAX) { setBig(s.size); setFile(null); } else { setBig(0); setFile(s); }
  }
  async function send() {
    if (!pick || !file) return;
    setBusy(true); setErr("");
    try {
      const f = new FormData(); f.set("doc_type_id", String(pick.type)); f.set("file", file);
      const r = await fetch("/api/staff/docs", { method: "POST", body: f }), d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(d.error || "Couldn't send it. Please try again."); return; }
      setToast(`${pick.name} sent`); setPick(null); setFile(null); router.refresh();
    } catch { setErr("Not sent. Check your internet and try again."); } finally { setBusy(false); }
  }
  const input = (icon: string, title: string, sub: string, accept: string, camera = false) => (
    <li><label className="sa-li sa-file"><span className="sa-ic"><PIcon name={icon} /></span><span className="f"><b>{title}</b><span className="sub" style={{ fontWeight: 500 }}>{sub}</span></span><PIcon name="right" /><input type="file" accept={accept} {...(camera ? { capture: "environment" } : {})} onChange={choose} /></label></li>
  );
  const choices = <ul className="sa-list">{input("cam", "Take a photo", "Open the camera", "image/*", true)}{input("img", "Choose a photo", "From your gallery", "image/*")}{input("file", "Choose a PDF", "From your files", "application/pdf")}</ul>;
  return (
    <>
      <ul className="sa-list">{docs.map((d) => (
        <li key={d.type}><div className="sa-li"><span className="sa-ic"><PIcon name="file" /></span>
          <span className="f"><b>{d.name}</b><span className="sub">{!d.id ? <span className={`sa-bg ${d.required ? "r" : "n"}`}>{d.required ? "Missing" : "Optional"}</span> : d.check === "check" ? <span className="sa-bg">Being checked</span> : d.check === "again" ? <><span className="sa-bg r">Send a new one</span>{d.note && <><br />“{d.note}”</>}</> : `Added ${d.added}`}</span></span>
          <span className="sa-do">{d.id && <Link className="sa-btn s" href={`/staff/documents/${d.id}`}>View</Link>}
          {(!d.id || d.check === "again") && <button className="sa-btn s pri" onClick={() => setPick(d)} aria-label={`Upload ${d.name}`}>Upload</button>}</span>
        </div></li>
      ))}</ul>
      {pick && !file && !big && <Sheet title={`Add ${pick.name}`} close={close}>{choices}<button className="sa-btn" onClick={close}>Cancel</button></Sheet>}
      {pick && big > 0 && <Sheet title="This file is too big" close={close}><p className="mu">The file is {(big / 1048576).toFixed(1)} MB. The limit is 4 MB. Take a photo instead, or choose a smaller file.</p>{choices}<button className="sa-btn" onClick={close}>Cancel</button></Sheet>}
      {pick && file && <Sheet title={pick.name} close={close}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="sa-doc">{file.type === "application/pdf" ? <p style={{ padding: 20 }}><b>PDF</b><br /><span className="mu">{file.name}</span></p> : url && <img src={url} alt="The photo you chose" style={{ maxHeight: "48vh" }} />}</div>
        <p className="mu" style={{ textAlign: "center" }}>{file.type === "application/pdf" ? "Is this the right file?" : "Is it clear and easy to read?"}</p>
        {err && <p className="sa-note bad" role="alert">{err}</p>}
        <div className="sa-two"><button className="sa-btn" disabled={busy} onClick={() => setFile(null)}>Choose again</button><button className="sa-btn pri" disabled={busy} onClick={send}>{busy ? "Sending…" : "Send"}</button></div>
      </Sheet>}
      {toast && <div className="sa-toast" role="status"><PIcon name="ok" />{toast}</div>}
    </>
  );
}
