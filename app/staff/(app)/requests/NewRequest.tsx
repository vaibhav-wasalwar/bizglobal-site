"use client";
import Link from "next/link";
import { useState } from "react";
import PIcon from "@/components/PIcon";
import { KIND, type ReqKind } from "@/lib/portal-text";
import { Sheet } from "../../ui";

export default function NewRequest({ kinds, startOpen }: { kinds: ReqKind[]; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <>
      <button className="sa-btn pri sa-narrow" onClick={() => setOpen(true)}><PIcon name="plus" /> New request</button>
      {open && <Sheet title="What do you need?" close={() => setOpen(false)}>
        <ul className="sa-list">{kinds.map((k) => (
          <li key={k}><Link className="sa-li" href={`/staff/requests/new/${k}`}><span className="sa-ic"><PIcon name={KIND[k].icon} /></span><span className="f"><b>{KIND[k].label}</b><span className="sub">{KIND[k].hint}</span></span><PIcon name="right" /></Link></li>
        ))}</ul>
        <button className="sa-btn" onClick={() => setOpen(false)}>Cancel</button>
      </Sheet>}
    </>
  );
}
