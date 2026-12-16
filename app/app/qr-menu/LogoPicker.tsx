"use client";
import { useState } from "react";
import Link from "next/link";
import { readLogo } from "@/lib/logo-file";
import type { LogoPlate } from "@/lib/standee";

/** Logo for the guest menu: upload or change it, and choose whether guests see it. */
export default function LogoPicker({ initialLogo, initialPlate, show, name, bg, ink }: { initialLogo: string; initialPlate: LogoPlate; show: boolean; name: string; bg: string; ink: string }) {
  const [logo, setLogo] = useState(initialLogo);
  const [colors, setColors] = useState<{ primary: string; accent: string; plate: LogoPlate } | null>(null);
  const [on, setOn] = useState(show);
  const [err, setErr] = useState("");

  async function onFile(file?: File) {
    setErr("");
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) { setErr("Choose a PNG, JPG, WebP or SVG image."); return; }
    try {
      const r = await readLogo(file);
      setLogo(r.data); setColors(r.colors); setOn(true);
    } catch { setErr("Couldn't read that image. Try a PNG or JPG."); }
  }
  const plate = colors?.plate ?? initialPlate;

  return (
    <>
      {colors && <><input type="hidden" name="logo" value={logo} /><input type="hidden" name="colors" value={JSON.stringify(colors)} /></>}
      <div className="gm-preview" style={{ background: bg, color: ink }}>
        <b>{name}</b>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo && on ? <img className={`gm-logo ${plate}`} src={logo} alt="Logo" /> : <span>{logo ? "Logo hidden" : "No logo yet"}</span>}
      </div>
      <label className="app-btn" style={{ cursor: "pointer", justifySelf: "start" }}>
        {logo ? "Change logo" : "Upload logo"}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {err && <div className="msg err">{err}</div>}
      <label className="check"><input type="checkbox" name="menu_logo" checked={on} onChange={(e) => setOn(e.target.checked)} /> Show my logo on the QR menu</label>
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>This is the same logo as on your printed QR standee. The menu also uses the two colours from your <Link className="u" href="/app/qr-standee">standee design</Link>.</p>
    </>
  );
}
