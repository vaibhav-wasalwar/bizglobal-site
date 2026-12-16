"use client";
import PIcon from "@/components/PIcon";

export default function StaffError({ reset }: { reset: () => void }) {
  return <div className="sa-emp"><div className="sa-ic"><PIcon name="chat" size={32} /></div><h2>This page didn&apos;t open</h2><p className="mu">Check your internet and try again.</p><button className="sa-btn pri" onClick={() => { reset(); window.location.reload(); }}>Try again</button></div>;
}
