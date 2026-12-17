"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import PIcon from "@/components/PIcon";
import { checkFile, isFaceDoc } from "@/lib/image-check";
import { STAFF_DOC_MB } from "@/lib/portal-text";
import { Sheet } from "../../ui";
import FaceCamera from "./FaceCamera";

export type Doc = { type: number; name: string; required: boolean; id: string; check: string; note: string; added: string };
const MAX = STAFF_DOC_MB * 1024 * 1024;

/** Makes big photos smaller before sending, still sharp enough to read. The size limit is checked on the original file first. */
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
  const [tries, setTries] = useState(0), [checking, setChecking] = useState(false), [bad, setBad] = useState(""), turn = useRef(0), [big, setBig] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [toast, setToast] = useState("");
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 4000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!file) { setUrl(""); return; } const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  const close = () => { if (busy) return; turn.current++; setPick(null); setFile(null); setBig(0); setErr(""); setBad(""); setTries(0); setChecking(false); };

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f || !pick) return;
    const mine = ++turn.current; setErr(""); setBad("");
    if (f.size > MAX) { setBig(f.size); setFile(null); return; }
    const s = await shrink(f);
    const send = s.size > MAX ? f : s;
    if (turn.current !== mine) return;
    setBig(0); setFile(send); setChecking(true);
    const no = await checkFile(pick.name, send).catch((x) => { console.error("[doc check]", x); return "We couldn't check this file. See that your internet works and choose it again."; });
    if (turn.current !== mine) return;
    setChecking(false); setBad(no); if (no) setTries((n) => n + 1);
  }
  async function send() {
    if (!pick || !file || checking || bad) return;
    setBusy(true); setErr("");
    try {
      const f = new FormData(); f.set("doc_type_id", String(pick.type)); f.set("file", file);
      const r = await fetch("/api/staff/docs", { method: "POST", body: f }), d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(d.error || "Couldn't send it. Please try again."); return; }
      setTries(0);
      setToast(`${pick.name} saved`); setPick(null); setFile(null); router.refresh();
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
          <span className="f"><b>{d.name}</b><span className="sub">{!d.id ? <span className={`sa-bg ${d.required ? "r" : "n"}`}>{d.required ? "Missing" : "Optional"}</span> : d.check === "again" ? <><span className="sa-bg r">Send a new one</span>{d.note && <><br />“{d.note}”</>}</> : `Added ${d.added}`}</span></span>
          <span className="sa-do">{d.id && <Link className="sa-btn s" href={`/staff/documents/${d.id}`}>View</Link>}
          {(!d.id || d.check === "again") && <button className="sa-btn s pri" onClick={() => setPick(d)} aria-label={`Upload ${d.name}`}>Upload</button>}</span>
        </div></li>
      ))}</ul>
      {pick && !file && !big && isFaceDoc(pick.name) && <FaceCamera title={`Add ${pick.name}`} close={close} choose={choose} done={(f) => { turn.current++; setErr(""); setBad(""); setChecking(false); setFile(f); }} />}
      {pick && !file && !big && !isFaceDoc(pick.name) && <Sheet title={`Add ${pick.name}`} close={close}>{choices}<button className="sa-btn" onClick={close}>Cancel</button></Sheet>}
      {pick && big > 0 && <Sheet title="This file is too big" close={close}><p className="mu">This file is {(Math.ceil(big / 104857.6) / 10).toFixed(1)} MB. The most you can send is {STAFF_DOC_MB} MB. Please choose a smaller file.</p>{choices}<button className="sa-btn" onClick={close}>Cancel</button></Sheet>}
      {pick && file && <Sheet title={pick.name} close={close}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="sa-doc">{file.type === "application/pdf" ? <p style={{ padding: 20 }}><b>PDF</b><br /><span className="mu">{file.name}</span></p> : url && <img src={url} alt="The photo you chose" style={{ maxHeight: "48vh" }} />}</div>
        <p className="mu" role="status" style={{ textAlign: "center" }}>{checking ? "Checking that it is clear…" : bad ? "This one can't be sent" : file.type === "application/pdf" ? "It is clear. Is this the right file?" : isFaceDoc(pick.name) ? "Your face is clear. Send this photo?" : "It is clear. Send this one?"}</p>
        {err && <p className="sa-note bad" role="alert">{err}</p>}
        {bad && <p className="sa-note bad" role="alert">{bad}{tries >= 3 && " If it still doesn't work, ask your owner to add it for you."}</p>}
        <div className={bad ? "" : "sa-two"}><button className={`sa-btn${bad ? " pri" : ""}`} style={bad ? { width: "100%" } : undefined} disabled={busy} onClick={() => { turn.current++; setFile(null); setErr(""); setBad(""); setChecking(false); }}>Choose again</button>{!bad && <button className="sa-btn pri" disabled={busy || checking} onClick={send}>{busy ? "Sending…" : checking ? "Checking…" : "Send"}</button>}</div>
      </Sheet>}
      {toast && <div className="sa-toast" role="status"><PIcon name="ok" />{toast}</div>}
    </>
  );
}
