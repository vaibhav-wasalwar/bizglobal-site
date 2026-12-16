"use client";
import { useRouter } from "next/navigation";

export default function Filters({ tab, type, staff, month, kinds, people }: { tab: string; type: string; staff: number; month: string; kinds: [string, string][]; people: [number, string][] }) {
  const router = useRouter();
  const go = (k: string, v: string) => {
    const q = new URLSearchParams({ tab, ...(type ? { type } : {}), ...(staff ? { staff: String(staff) } : {}), ...(month ? { month } : {}) });
    if (v) q.set(k, v); else q.delete(k);
    router.push(`/app/requests?${q}`);
  };
  return (
    <div className="rq-filters">
      <select aria-label="Type of request" value={type} onChange={(e) => go("type", e.target.value)}><option value="">All types</option>{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <select aria-label="Staff member" value={staff || ""} onChange={(e) => go("staff", e.target.value)}><option value="">All staff</option>{people.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      {tab !== "pending" && <input type="month" aria-label="Month it was sent" value={month} onChange={(e) => go("month", e.target.value)} />}
    </div>
  );
}
