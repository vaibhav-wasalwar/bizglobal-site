"use client";
import { useState } from "react";

export default function LinkList({ rows }: { rows: { id: number; name: string; phone: string; url: string; status: string }[] }) {
  const [done, setDone] = useState<Record<number, boolean>>({});
  const click = (id: number) => {
    setDone((d) => ({ ...d, [id]: true }));
    fetch("/api/biz/wa/click", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
  };
  return (
    <table>
      <tbody>{rows.map((r) => {
        const sent = done[r.id] || r.status !== "pending";
        return (
          <tr key={r.id} style={sent ? { opacity: 0.55 } : undefined}>
            <td><b>{r.name || "Customer"}</b><br /><span className="muted" style={{ fontSize: 13 }}>+{r.phone}</span></td>
            <td style={{ textAlign: "right" }}>
              <a className={`app-btn sm${sent ? "" : " pri"}`} href={r.url} target="_blank" rel="noopener" onClick={() => click(r.id)}>{sent ? "Opened ✓" : "Send"}</a>
            </td>
          </tr>
        );
      })}</tbody>
    </table>
  );
}
