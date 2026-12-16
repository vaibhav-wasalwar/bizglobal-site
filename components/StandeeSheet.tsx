import Link from "next/link";
import Standee from "./Standee";
import StandeeDownload from "./StandeeDownload";
import { STANDEE_SIZES, type StandeeKind, type StandeeSettings, type StandeeSize } from "@/lib/standee";

/** Size picker + printable sheet of standees; sets the paper size so cards come out at real A6/A5/A4 size. */
export default function StandeeSheet({ kind, size, path, s, name, logo, cards, sub, filename }: {
  kind: StandeeKind; size: StandeeSize; path: string; s: StandeeSettings; name: string; logo: string; filename: string;
  cards: { key: string; qr: string; label?: string }[]; sub?: string;
}) {
  return (
    <>
      <style>{`@page { size: A4 ${size === "a5" ? "landscape" : "portrait"}; margin: 0; }`}</style>
      <div className="app-card" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        <b style={{ marginRight: 4 }}>Size</b>
        {(Object.keys(STANDEE_SIZES) as StandeeSize[]).map((k) => (
          <Link key={k} href={`${path}?size=${k}`} className={`app-btn sm${k === size ? " pri" : ""}`}>{STANDEE_SIZES[k].label}</Link>
        ))}
        <span style={{ marginLeft: "auto", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <Link href="/app/qr-standee" className="linkbtn">Change logo, colours &amp; text</Link>
          <StandeeDownload size={size} filename={filename} />
        </span>
      </div>
      <div id="std-sheet" className={`print-area std-sheet ${size}`}>
        {cards.map((c) => <Standee key={c.key} kind={kind} s={s} name={name} logo={logo} qr={c.qr} label={c.label} sub={sub} />)}
      </div>
    </>
  );
}
