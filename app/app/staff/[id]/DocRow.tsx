"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type Doc = { id: string; mime: string; size: string; on: string; by: string } | null;

/** Big phone photos are scaled down before upload; PDFs and small images go as they are. */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.size < 500_000) return file;
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, 2000 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    return out && out.size < file.size ? out : file;
  } catch { return file; }
}

/** One document on the checklist: upload, view, download, replace or delete. */
export default function DocRow({ staffId, typeId, name, required, retired, doc }: { staffId: number; typeId: number; name: string; required: boolean; retired?: boolean; doc: Doc }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  async function send(label: string, url: string, init: RequestInit) {
    setBusy(label); setErr("");
    try {
      const res = await fetch(url, init);
      if (res.ok) router.refresh();
      else setErr((await res.json().catch(() => null))?.error || "Something went wrong. Please try again.");
    } catch { setErr("No connection. Please try again."); }
    setBusy("");
  }
  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file || (doc && !confirm(`Replace ${name}? The old file will be deleted.`))) return;
    setBusy("Uploading…");
    const blob = await shrink(file);
    if (blob.size > 4 * 1024 * 1024) { setBusy(""); setErr("This file is bigger than 4 MB. Please choose a smaller one."); return; }
    const body = new FormData();
    body.set("staff_id", String(staffId)); body.set("doc_type_id", String(typeId)); body.set("file", blob, "document");
    await send("Uploading…", "/api/biz/staff-docs", { method: "POST", body });
  }
  const url = doc ? `/api/biz/staff-docs/${doc.id}` : "";
  const info = doc ? `${doc.mime === "application/pdf" ? "PDF" : "Photo"} · ${doc.size} · ${doc.on}${doc.by ? ` by ${doc.by}` : ""}` : required ? "Required" : "Optional";

  return (
    <li className="sp-doc">
      <div className="sp-doc-name"><b>{name}</b><span className="muted">{info}{retired ? " · no longer on your list" : ""}</span></div>
      <span className={`badge ${doc ? "g" : required ? "r" : "n"}`}>{doc ? "Uploaded" : required ? "Missing" : "Not added"}</span>
      <div className="sp-doc-btns">
        {doc && <><a className="app-btn sm" href={url} target="_blank" rel="noreferrer">View</a><a className="app-btn sm" href={`${url}?download=1`}>Download</a></>}
        {!retired && (
          <label className={`app-btn sm${doc ? "" : " pri"}`}>{busy || (doc ? "Replace" : "Upload")}
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={!!busy} onChange={(e) => upload(e.target)} aria-label={`${doc ? "Replace" : "Upload"} ${name}`} />
          </label>
        )}
        {doc && <button className="app-btn sm" disabled={!!busy} title={`Delete ${name}`} onClick={() => { if (confirm(`Delete ${name}? This can't be undone.`)) send("Deleting…", url, { method: "DELETE" }); }}>✕</button>}
      </div>
      {err && <div className="msg err">{err}</div>}
    </li>
  );
}
