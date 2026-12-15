"use client";

import { useEffect, useRef, useState } from "react";

/** A review comment cut to four lines, with "See more" only when there is more to see. */
export default function ReviewText({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const ro = new ResizeObserver(() => setLong(el.scrollHeight > el.clientHeight + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, text]);

  return (
    <div>
      <p ref={ref} className={`rv-text${open ? "" : " cut"}`}>{text}</p>
      {long && <button type="button" className="rv-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "See less" : "See more"}</button>}
    </div>
  );
}
