"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import PIcon from "@/components/PIcon";
import { faceProblem, findFace, loadFaces, type Found } from "@/lib/image-check";
import "./face.css";

const HOLD = 3; // good looks in a row before the photo is taken
const Brackets = () => <path d="M4 24V16A12 12 0 0 1 16 4h8M76 4h8a12 12 0 0 1 12 12v8M96 76v8a12 12 0 0 1-12 12h-8M24 96h-8A12 12 0 0 1 4 84v-8" />;

/** What to tell the person right now, or "" when the face sits well in the oval. The oval is given in the same 0 to 1 measure as the picture. */
function tip(f: Found, oval: { x: number; y: number; w: number; h: number }, width: number): string {
  if (!f.count) return f.q && f.q.bright < 60 ? "It is too dark. Face the light." : "Put your face inside the oval";
  if (f.count > 1) return "Only you should be in the picture";
  const wide = f.size / (oval.w * width);
  if (wide > 1.25) return "Move back a little";
  if (f.inside < 0.9 || Math.abs(f.cx - oval.x - oval.w / 2) > oval.w * 0.25 || Math.abs(f.cy - oval.y - oval.h / 2) > oval.h * 0.22) return "Move your face to the middle of the oval";
  if (wide < 0.55) return "Come a little closer";
  if (f.turned > 3) return "Look straight at the camera";
  if (f.q && f.q.bright < 50) return "It is too dark. Face the light.";
  if (faceProblem(f)) return "Hold the phone still";
  return "";
}

/** Two steps, like a face scan: an explaining screen, then the camera. Everything is checked on this phone; only the finished photo goes back to the page. */
export default function FaceCamera({ title, close, done, choose }: { title: string; close: () => void; done: (f: File) => void; choose: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  const [on, setOn] = useState(false), [err, setErr] = useState(""), [pct, setPct] = useState(0), [say, setSay] = useState("Starting the camera…"), [good, setGood] = useState(false), [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), oval = useRef<HTMLDivElement>(null), shut = useRef(close), finish = useRef(done);
  useEffect(() => { shut.current = close; finish.current = done; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus(); loadFaces().catch(() => {}); // get the helper files while the person reads
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") shut.current(); };
    document.addEventListener("keydown", key); document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = ""; before?.focus?.(); };
  }, []);

  const stopped = useCallback((e: unknown) => {
    const n = (e as { name?: string })?.name;
    setOn(false); setReady(false);
    setErr(n === "NotAllowedError" || n === "SecurityError" ? "The camera is blocked. Allow it in your browser settings, or choose a photo instead." : n === "NotFoundError" || n === "NoCamera" ? "We can't find a camera here. Choose a photo instead." : n === "NotReadableError" ? "Another app is using the camera. Close it and try again." : "The face check didn't start. See that your internet works and try again, or choose a photo.");
  }, []);

  useEffect(() => {
    if (!on) return;
    let live = true, stream: MediaStream | null = null;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: "NoCamera" });
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } } });
        const v = video.current;
        if (!live || !v) { stream.getTracks().forEach((t) => t.stop()); return; }
        v.srcObject = stream; await v.play(); setReady(true); setSay("Put your face inside the oval");
        await loadFaces();
        let hits = 0;
        while (live) {
          const a = v.getBoundingClientRect(), o = oval.current!.getBoundingClientRect(), W = v.videoWidth, H = v.videoHeight;
          if (!W || !a.width) { await new Promise((r) => setTimeout(r, 150)); continue; }
          // Look only at the part of the camera picture that is on the screen.
          const k = Math.max(a.width / W, a.height / H), w = a.width / k, h = a.height / k;
          const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h);
          c.getContext("2d")!.drawImage(v, (W - w) / 2, (H - h) / 2, w, h, 0, 0, c.width, c.height);
          const f = await findFace(c, c.width, c.height, true);
          if (!live) return;
          const t = tip(f, { x: (o.left - a.left) / a.width, y: (o.top - a.top) / a.height, w: o.width / a.width, h: o.height / a.height }, c.width);
          hits = t ? 0 : hits + 1;
          setGood(!t); setSay(t || "Hold still…");
          setPct(t ? (!f.count ? 0 : Math.round(25 + 35 * Math.min(1, f.inside))) : Math.min(95, 60 + hits * 15));
          if (hits >= HOLD) {
            const no = faceProblem(await findFace(c, c.width, c.height));
            if (!live) return;
            const blob = no ? null : await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.92));
            if (blob && live) {
              setPct(100); setSay("Your face is clear"); v.pause();
              await new Promise((r) => setTimeout(r, 900));
              if (live) finish.current(new File([blob], "photo.jpg", { type: "image/jpeg" }));
              return;
            }
            hits = 0; setGood(false);
          }
          await new Promise((r) => setTimeout(r, 120));
        }
      } catch (e) { if (live) { console.error("[face camera]", (e as Error)?.name, (e as Error)?.message); stopped(e); } }
      finally { stream?.getTracks().forEach((t) => t.stop()); }
    })();
    return () => { live = false; stream?.getTracks().forEach((t) => t.stop()); };
  }, [on, stopped]);

  const x = <button className="fv-x" onClick={close} aria-label="Close"><PIcon name="x" size={22} /></button>;
  const other = <label className="fv-other">Choose a photo instead<input type="file" accept="image/*" onChange={choose} /></label>;
  return (
    <div className="fv-bg"><div className={`fv${on ? " cam" : ""}`} role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
      {x}
      {!on ? <>
        <div className="fv-step"><span>Verification progress <b>50%</b></span><i className="fv-bar"><i style={{ width: "50%" }} /></i></div>
        <div className="fv-mid">
          <div className="fv-art" aria-hidden="true"><span /><svg viewBox="0 0 100 100"><g className="br" transform="translate(20 20) scale(.6)"><Brackets /></g><circle cx="50" cy="42" r="9" /><rect x="35" y="54" width="30" height="17" rx="7" /></svg></div>
          <h2>Face verification</h2>
          <p>We check that your face is clear and fully visible. Take off a mask, cap or sunglasses.</p>
          <p className="fv-safe"><PIcon name="lock" size={16} /> Checked on this device. No AI service sees it.</p>
          {err && <p className="sa-note bad" role="alert">{err}</p>}
        </div>
        <div className="fv-foot"><button className="fv-go" onClick={() => { setErr(""); setPct(0); setGood(false); setSay("Starting the camera…"); setOn(true); }}>{err ? "Try again" : "Verify my face"}</button>{other}</div>
      </> : <>
        <div className="fv-stage"><video ref={video} playsInline muted aria-label="Camera" className={ready ? "go" : ""} />
          <div className={`fv-oval${good ? " ok" : ""}`} ref={oval}>
            <svg className="el" viewBox="0 0 100 100" preserveAspectRatio="none"><ellipse cx="50" cy="50" rx="49.5" ry="49.5" /></svg>
            <svg className="br" viewBox="0 0 100 100" preserveAspectRatio="none"><Brackets /></svg>
          </div></div>
        <div className={`fv-sheet${good ? " ok" : ""}`}>
          <strong>{pct}%</strong><h2 role="status">{say}</h2>
          <i className="fv-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Face check"><i style={{ width: `${pct}%` }} /></i>
          <p>Look straight at the camera and keep your face still. The photo is taken by itself.</p>{other}
        </div>
      </>}
    </div></div>
  );
}
