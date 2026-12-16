import { standeePalette, type StandeeKind, type StandeeSettings } from "@/lib/standee";

const SUB: Record<StandeeKind, string> = {
  menu: "Open your phone camera and point it at the code",
  review: "Loved your visit? Tap the stars. Takes 5 seconds.",
};

/**
 * The one generic QR standee template. Sizes itself to its box (container units),
 * so the same markup prints as an A6 table card, an A5 standee or an A4 poster.
 */
export default function Standee({
  kind, s, name, logo, qr, label, sub,
}: {
  kind: StandeeKind; s: StandeeSettings; name: string; logo?: string; qr: string; label?: string; sub?: string;
}) {
  const p = standeePalette(s);
  const vars = { "--bg": p.bg, "--ink": p.ink, "--acc": p.accent, "--acc-ink": p.accentInk, "--soft": p.soft, "--deep": p.deep } as React.CSSProperties;
  const showName = s.show_name || !logo;
  return (
    <div className="std-wrap">
      <div className="std" style={vars}>
        <i className="std-blob b1" /><i className="std-blob b2" />
        <div className="std-head">
          {logo ? (
            <div className={`std-logo plate-${s.plate}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logo} alt="" />
            </div>
          ) : (
            <div className="std-mono">{(name.trim()[0] || "B").toUpperCase()}</div>
          )}
          {showName && <div className="std-name">{name}</div>}
          {s.tagline && <div className="std-tag">{s.tagline}</div>}
        </div>
        <div className="std-qr">
          <i className="c tl" /><i className="c tr" /><i className="c bl" /><i className="c br" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr ? <img src={qr} alt="QR code" /> : <div className="std-qr-empty" />}
        </div>
        <div className="std-bottom">
          {kind === "review" && <div className="std-stars">★★★★★</div>}
          <div className="std-cta"><span className="std-arrow">▲</span>{kind === "menu" ? s.cta_menu : s.cta_review}</div>
          <div className="std-sub">{sub ?? SUB[kind]}</div>
          {label && <div className="std-label">{label}</div>}
        </div>
      </div>
    </div>
  );
}
