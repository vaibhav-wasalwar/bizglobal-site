"use client";
import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NavIcon } from "../app/icons";
import { TEAM_NAV } from "./nav";
import { brand } from "@/lib/content";
import ThemeToggle from "@/components/ThemeToggle";

type Props = { name: string; roleLabel: string; viaAdmin: boolean; allowed: string[]; children: React.ReactNode };

export default function TeamShell({ name, roleLabel, viaAdmin, allowed, children }: Props) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className={`app-shell${open ? " open" : ""}`}>
      <aside className="app-side">
        <Link href="/team" className="brand" onClick={() => setOpen(false)}>
          <span className="brand-stack"><BrandLogo tone="auto" height={26} /><small>Team workspace</small></span>
        </Link>
        {TEAM_NAV.map((g) => {
          const items = g.items.filter((i) => allowed.includes(i.perm));
          if (!items.length) return null;
          return (
            <div key={g.title}>
              <h6>{g.title}</h6>
              {items.map((i) => i.soon ? (
                <span key={i.href} className="app-side-soon"><span className="i"><NavIcon name={i.icon} /></span>{i.label}<span className="soon">SOON</span></span>
              ) : (
                <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
                  className={(i.href === "/team" ? path === "/team" : path?.startsWith(i.href)) ? "on" : ""}>
                  <span className="i"><NavIcon name={i.icon} /></span>{i.label}
                </Link>
              ))}
            </div>
          );
        })}
        <div style={{ marginTop: 18 }}><ThemeToggle /></div>
        <div className="team-me"><span className="team-av">{initials || "?"}</span><span><b>{name}</b><small>{roleLabel}</small></span></div>
        <form action={viaAdmin ? "/api/logout" : "/api/auth/logout"} method="post">
          <button className="app-side-out"><span className="i"><NavIcon name="logout" /></span>Sign out</button>
        </form>
      </aside>
      <main className="app-main">
        <button className="app-btn sm app-menu" onClick={() => setOpen(!open)}>{open ? "Close menu" : "☰ Menu"}</button>
        {children}
      </main>
    </div>
  );
}
