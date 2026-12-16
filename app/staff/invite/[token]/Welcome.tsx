"use client";
import { useState } from "react";

export default function Welcome({ name, text, initials, button, children }: { name: string; text: string; initials: string; button: string; children: React.ReactNode }) {
  const [go, setGo] = useState(false);
  if (go) return children;
  return (
    <>
      <div className="sa-emp" style={{ padding: "18px 0 0" }}><div className="sa-av lg">{initials}</div><h1>Welcome, {name}</h1><p className="mu">{text}</p></div>
      <p className="sa-note">See your attendance, salary slips and leave, and send requests to your owner.</p>
      <button className="sa-btn pri" onClick={() => setGo(true)}>{button}</button>
      <p className="mu sm" style={{ textAlign: "center" }}>Not {name}? Close this page and tell your owner.</p>
    </>
  );
}
