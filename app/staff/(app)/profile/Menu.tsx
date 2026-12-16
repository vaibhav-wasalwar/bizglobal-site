"use client";
import Link from "next/link";
import { useState } from "react";
import PIcon from "@/components/PIcon";
import { initials } from "@/lib/portal-text";
import type { StaffJob } from "@/lib/staff-session";
import { logout, switchJob } from "../../actions";
import { REMEMBER } from "../../StaffLogin";
import { Sheet } from "../../ui";

export default function Menu({ jobs, now }: { jobs: StaffJob[]; now: number }) {
  const [open, setOpen] = useState<"" | "switch" | "out">("");
  const item = (icon: string, title: React.ReactNode, sub: string) => <><span className="sa-ic"><PIcon name={icon} /></span><span className="f"><b>{title}</b><span className="sub">{sub}</span></span><PIcon name="right" /></>;
  return (
    <>
      <ul className="sa-list">
        <li><Link className="sa-li" href="/staff/profile/pin">{item("lock", "Change PIN", "4-digit PIN")}</Link></li>
        {jobs.length > 1 && <li><button className="sa-li" onClick={() => setOpen("switch")}>{item("store", "Switch restaurant", jobs.find((j) => j.id === now)?.business ?? "")}</button></li>}
        <li><button className="sa-li" onClick={() => setOpen("out")}>{item("logout", <span className="red">Log out</span>, "From this phone or computer")}</button></li>
      </ul>
      {open === "switch" && <Sheet title="Switch restaurant" close={() => setOpen("")}>
        <ul className="sa-list">{jobs.map((j) => <li key={j.id}><button className="sa-li" onClick={() => switchJob(j.id)}><span className="sa-av">{initials(j.business)}</span><span className="f"><b>{j.business}</b><span className="sub">{j.role}</span></span>{j.id === now && <PIcon name="ok" size={24} />}</button></li>)}</ul>
        <p className="mu sm">Attendance, salary and requests are separate for each one.</p><button className="sa-btn" onClick={() => setOpen("")}>Close</button>
      </Sheet>}
      {open === "out" && <Sheet title="Log out?" close={() => setOpen("")}>
        <p className="mu">You will need your mobile number and PIN to log in again.</p>
        <form action={logout} onSubmit={() => { try { localStorage.removeItem(REMEMBER); } catch { /* private mode */ } }}><button className="sa-btn bad w">Log out</button></form><button className="sa-btn" onClick={() => setOpen("")}>Stay logged in</button>
      </Sheet>}
    </>
  );
}
