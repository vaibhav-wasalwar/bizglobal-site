"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type SearchStaff = { id: number; name: string; role: string; phone: string; active: boolean };

/** Type a name (or phone) and open that person's profile. Enter opens the first match. */
export default function StaffSearch({ staff }: { staff: SearchStaff[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase(), digits = t.replace(/\D/g, "");
  const found = !t ? [] : staff
    .filter((s) => s.name.toLowerCase().includes(t) || (digits.length >= 3 && s.phone.includes(digits)))
    .sort((a, b) => Number(b.name.toLowerCase().startsWith(t)) - Number(a.name.toLowerCase().startsWith(t)))
    .slice(0, 8);
  return (
    <form className="sp-search" role="search" onSubmit={(e) => { e.preventDefault(); if (found[0]) router.push(`/app/staff/${found[0].id}`); }}>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setQ(""); }}
        placeholder="Search staff by name or phone" aria-label="Search staff by name or phone" autoComplete="off" />
      {t && (
        <div className="sp-results">
          {found.map((s) => (
            <Link key={s.id} href={`/app/staff/${s.id}`}>
              <b>{s.name}</b><span className="muted">{[s.role, s.phone && `+${s.phone}`].filter(Boolean).join(" · ")}</span>{!s.active && <span className="badge n">Left</span>}
            </Link>
          ))}
          {found.length === 0 && <p className="muted">No staff found for “{q.trim()}”.</p>}
        </div>
      )}
    </form>
  );
}
