import type { Product } from "@/lib/content";

// Placeholder phone mock-up. Swap for a real photo with next/image when ready.
export default function ProductVisual({ p }: { p: Product }) {
  return (
    <div className="feature-visual" style={{ background: p.tint }}>
      <div className="mock">
        {p.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <div className="big big-img"><img src={p.logo} alt="" width={52} height={52} /></div>
        ) : (
          <div className="big" style={{ background: p.accent }}>{p.icon}</div>
        )}
        <div className="bar" style={{ width: "80%" }} />
        <div className="bar" style={{ width: "60%" }} />
        <div className="bar" style={{ width: "90%" }} />
        <div className="bar" style={{ width: "45%", background: p.accent, opacity: 0.5 }} />
      </div>
    </div>
  );
}
