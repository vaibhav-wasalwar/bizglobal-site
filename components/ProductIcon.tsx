import type { Product } from "@/lib/content";

/** Small product icon tile: the product's logo image, or the old coloured symbol as a fallback. */
export default function ProductIcon({ p, size = 38 }: { p: Product; size?: number }) {
  if (p.logo)
    return (
      <span className="ico ico-img" style={{ width: size, height: size }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.logo} alt="" width={Math.round(size * 0.72)} height={Math.round(size * 0.72)} />
      </span>
    );
  return <span className="ico" style={{ background: p.accent, width: size, height: size }}>{p.icon}</span>;
}
