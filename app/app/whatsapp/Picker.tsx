"use client";
import { useState } from "react";

type T = { id: number; title: string; body: string; meta: boolean };

/** Template dropdown plus a live preview with {{1}} = "Priya" and the {{2}}/{{3}} values filled in. */
export default function Picker({ templates, cloud }: { templates: T[]; cloud: boolean }) {
  const [id, setId] = useState(templates[0]?.id ?? 0);
  const [x2, setX2] = useState("");
  const [x3, setX3] = useState("");
  const t = templates.find((x) => x.id === id) ?? templates[0];
  const text = (t?.body || "").replace(/\{\{(\d+)\}\}/g, (_, d) => (d === "1" ? "Priya" : d === "2" ? x2 || "{{2}}" : d === "3" ? x3 || "{{3}}" : ""));
  const uses2 = /\{\{2\}\}/.test(t?.body || ""), uses3 = /\{\{3\}\}/.test(t?.body || "");
  return (
    <>
      <label>Message<select name="template_id" value={id} onChange={(e) => setId(Number(e.target.value))}>{templates.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
      {(uses2 || uses3) && (
        <div className="row">
          {uses2 && <label>Value for {"{{2}}"}<input name="extra2" value={x2} onChange={(e) => setX2(e.target.value)} placeholder="20% off" maxLength={100} /></label>}
          {uses3 && <label>Value for {"{{3}}"}<input name="extra3" value={x3} onChange={(e) => setX3(e.target.value)} maxLength={100} /></label>}
        </div>
      )}
      <div className="wa-bubble"><span className="muted" style={{ fontSize: 12 }}>Preview</span><div>{text}</div></div>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {cloud ? (t?.meta ? "Sends automatically through your WhatsApp Business API number." : "This template has no Meta name, so it will use tap-to-send links.") : "You'll get a list: tap Send for each customer and WhatsApp opens with the message ready."}
      </p>
    </>
  );
}
