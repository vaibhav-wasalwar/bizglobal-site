import Link from "next/link";

/** A pop-up opened by a ?query link; closing goes back to `close`. Works without client JS. */
export default function Modal({ title, close, children, width = 560 }: { title: string; close: string; children: React.ReactNode; width?: number }) {
  return (
    <div className="modal-bg">
      <div className="modal" style={{ maxWidth: width }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <Link href={close} className="app-btn sm" aria-label="Close">✕</Link>
        </div>
        {children}
      </div>
    </div>
  );
}
