"use client";
import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import Standee from "@/components/Standee";
import { readLogo } from "@/lib/logo-file";
import { STANDEE_DEFAULTS, type LogoPlate, type StandeeSettings } from "@/lib/standee";
import { saveStandee } from "./actions";

export default function Editor({ initial, initialLogo, name, menuQr, reviewQr, canEdit }: {
  initial: StandeeSettings; initialLogo: string; name: string; menuQr: string; reviewQr: string; canEdit: boolean;
}) {
  const [s, setS] = useState(initial);
  const [logo, setLogo] = useState(initialLogo);
  const [logoColors, setLogoColors] = useState<{ primary: string; accent: string; plate: LogoPlate } | null>(null);
  const [err, setErr] = useState("");
  const set = (patch: Partial<StandeeSettings>) => setS((v) => ({ ...v, ...patch }));

  async function onFile(file?: File) {
    setErr("");
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) { setErr("Choose a PNG, JPG, WebP or SVG image."); return; }
    try {
      const { data, colors } = await readLogo(file);
      setLogo(data); setLogoColors(colors);
      setS((v) => (v.auto ? { ...v, ...colors } : { ...v, plate: colors.plate }));
    } catch { setErr("Couldn't read that image. Try a PNG or JPG."); }
  }

  async function useLogoColors() {
    let colors = logoColors;
    if (!colors && logo) {
      const blob = await (await fetch(logo)).blob();
      colors = (await readLogo(new File([blob], "logo", { type: blob.type }))).colors;
      setLogoColors(colors);
    }
    set({ ...(colors ?? { primary: STANDEE_DEFAULTS.primary, accent: STANDEE_DEFAULTS.accent }), auto: true });
  }

  return (
    <div className="std-editor">
      <div className="app-card">
        {!canEdit && <p className="muted">Only the owner can change the design.</p>}
        <ActionForm action={saveStandee} submit="Save design" resetOnSuccess={false}>
          <input type="hidden" name="settings" value={JSON.stringify(s)} />
          <input type="hidden" name="logo" value={logo} />

          <h2 style={{ margin: 0 }}>1. Your logo</h2>
          <div className="std-logo-pick">
            <div className="thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo ? <img src={logo} alt="Logo" /> : <span className="muted" style={{ fontSize: 12 }}>No logo</span>}
            </div>
            <div style={{ display: "grid", gap: 6 }}>
              <label className="app-btn" style={{ cursor: "pointer" }}>
                {logo ? "Change logo" : "Upload logo"}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => onFile(e.target.files?.[0])} />
              </label>
              {logo && <button type="button" className="linkbtn" onClick={() => { setLogo(""); setLogoColors(null); }}>Remove logo</button>}
            </div>
          </div>
          {err && <div className="msg err">{err}</div>}
          {logo && (
            <label>Logo background
              <select value={s.plate} onChange={(e) => set({ plate: e.target.value as LogoPlate })}>
                <option value="light">White card (for dark or coloured logos)</option>
                <option value="dark">Dark card (for white logos)</option>
                <option value="none">No card, straight on the colour</option>
              </select>
            </label>
          )}
          <label className="check"><input type="checkbox" checked={s.show_name} onChange={(e) => set({ show_name: e.target.checked })} /> Show business name under the logo</label>

          <h2 style={{ margin: "8px 0 0" }}>2. Colours</h2>
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
            {s.auto ? "Taken from your logo automatically. Pick a colour to change it." : "Picked by hand."}
          </p>
          <div className="std-colors">
            <label>Background<input type="color" value={s.primary} onChange={(e) => set({ primary: e.target.value, auto: false })} /></label>
            <label>Button &amp; frame<input type="color" value={s.accent} onChange={(e) => set({ accent: e.target.value, auto: false })} /></label>
          </div>
          {!s.auto && logo && <button type="button" className="linkbtn" style={{ justifySelf: "start" }} onClick={useLogoColors}>Use colours from my logo again</button>}

          <h2 style={{ margin: "8px 0 0" }}>3. Words</h2>
          <label>Tagline (optional)
            <input value={s.tagline} maxLength={80} placeholder="Fresh coffee, every morning" onChange={(e) => set({ tagline: e.target.value })} />
          </label>
          <label>Text under the menu QR
            <input value={s.cta_menu} maxLength={40} onChange={(e) => set({ cta_menu: e.target.value })} onBlur={(e) => !e.target.value.trim() && set({ cta_menu: STANDEE_DEFAULTS.cta_menu })} />
          </label>
          <label>Text under the review QR
            <input value={s.cta_review} maxLength={40} onChange={(e) => set({ cta_review: e.target.value })} onBlur={(e) => !e.target.value.trim() && set({ cta_review: STANDEE_DEFAULTS.cta_review })} />
          </label>
        </ActionForm>
      </div>
      <div>
        <div className="std-previews">
          <div><p className="muted" style={{ margin: "0 0 6px", fontSize: 13 }}>Menu QR</p>
            <Standee kind="menu" s={s} name={name} logo={logo} qr={menuQr} label="Table 1" /></div>
          <div><p className="muted" style={{ margin: "0 0 6px", fontSize: 13 }}>Review QR</p>
            <Standee kind="review" s={s} name={name} logo={logo} qr={reviewQr} /></div>
        </div>
      </div>
    </div>
  );
}
