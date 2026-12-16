"use client";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import Link from "next/link";
import { artFor } from "@/lib/stock-art";

/** The item's own photo, or a picture that fits its name. */
export function Photo({ name, group = "", src = "", dish = false }: { name: string; group?: string; src?: string; dish?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img className="iv-ph" src={src} alt="" loading="lazy" />;
  const a = artFor(name, group, dish ? "🍽️" : "📦");
  return <span className="iv-ph" style={{ background: `rgba(${a.rgb}, .2)` }} aria-hidden="true">{a.emoji}</span>;
}

export type Row = { key: string | number; find: string; cells: React.ReactNode[] };
const PAGE = 10;
/** One clean table with a title, a search box and its main button. Every Inventory section uses it. */
export function Screen({ title, sub, find, action, note, heads, rows, empty, cls = "", paged = true }: {
  title: string; sub?: React.ReactNode; find: string; action?: React.ReactNode; note?: React.ReactNode; heads: string[]; rows: Row[]; empty: React.ReactNode; cls?: string; paged?: boolean;
}) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(1);
  const s = q.trim().toLowerCase();
  const hits = rows.filter((r) => !s || r.find.toLowerCase().includes(s));
  const pages = paged ? Math.max(1, Math.ceil(hits.length / PAGE)) : 1, page = Math.min(at, pages);
  const shown = new Set((paged ? hits.slice((page - 1) * PAGE, page * PAGE) : hits).map((r) => r.key));
  const from = Math.max(1, Math.min(page - 2, pages - 4));
  return (
    <div className="app-card iv-card">
      <div className="iv-head">
        <div className="iv-title"><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
        {rows.length > 0 && <input type="search" className="iv-search" value={q} placeholder={find} aria-label={find}
          onChange={(e) => { setQ(e.target.value); setAt(1); }} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />}
        {action}
      </div>
      {note}
      {rows.length === 0 ? <p className="muted" style={{ margin: 0 }}>{empty}</p> : (
        <div className="iv-scroll"><table className={`iv-table ${cls}`}>
          <thead><tr>{heads.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          {/* Rows that don't match stay in the page, hidden, so numbers typed in a stock count are not lost. */}
          <tbody>{rows.map((r) => <tr key={r.key} hidden={!shown.has(r.key)}>{r.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
        </table></div>
      )}
      {rows.length > 0 && hits.length === 0 && <p className="muted" style={{ margin: "16px 12px 0" }}>Nothing found for “{q.trim()}”.</p>}
      {pages > 1 && (
        <div className="iv-foot">
          <span>Showing {(page - 1) * PAGE + 1} to {Math.min(page * PAGE, hits.length)} of {hits.length}</span>
          <div className="iv-pages">
            <button type="button" disabled={page === 1} onClick={() => setAt(page - 1)} aria-label="Previous page">‹</button>
            {Array.from({ length: Math.min(5, pages) }, (_, i) => from + i).map((p) => <button key={p} type="button" className={p === page ? "on" : ""} aria-current={p === page ? "page" : undefined} onClick={() => setAt(p)}>{p}</button>)}
            <button type="button" disabled={page === pages} onClick={() => setAt(page + 1)} aria-label="Next page">›</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The ⋯ button. Its menu opens above everything, so the table can't cut it off. */
export function RowMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId(), btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  const place = () => {
    const b = btn.current!.getBoundingClientRect(), m = box.current!;
    const h = m.offsetHeight, below = b.bottom + 6;
    m.style.top = `${below + h > innerHeight - 8 ? Math.max(8, b.top - h - 6) : below}px`;
    m.style.left = `${Math.max(8, Math.min(b.right + 12 - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
  };
  return (
    <>
      <button ref={btn} type="button" className="iv-icon" popoverTarget={id} aria-label={label}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M8 12h.01M12 12h.01M16 12h.01" /></svg></button>
      <div ref={box} id={id} popover="auto" className="iv-menu" onToggle={(e) => { if (e.newState === "open") place(); }} onClick={(e) => { if ((e.target as HTMLElement).closest("a")) box.current?.hidePopover(); }}>{children}</div>
    </>
  );
}

export const Pencil = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>;

/** Picks the dish for a new recipe, then opens its form. */
export function DishPick({ dishes }: { dishes: { id: number; name: string }[] }) {
  const router = useRouter();
  if (!dishes.length) return <p className="muted" style={{ margin: 0 }}>Every dish on your menu has a recipe. Add new dishes in <Link className="u" href="/app/qr-menu">QR menu</Link>.</p>;
  return (
    <label>Which dish?<select defaultValue="" onChange={(e) => { if (e.target.value) router.push(`/app/inventory?tab=recipes&dish=${e.target.value}`, { scroll: false }); }}>
      <option value="">Pick a dish</option>{dishes.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
  );
}
