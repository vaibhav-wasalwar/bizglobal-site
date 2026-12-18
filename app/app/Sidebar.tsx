"use client";
import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";
import { usePathname, useSearchParams } from "next/navigation";
import { Fragment, useState } from "react";
import { NAV } from "./nav";
import { accessForPath, accessLabel, canOpen, levelOf, roleName, type Access } from "@/lib/access";
import ViewOnly from "./ViewOnly";
import { NavIcon } from "./icons";
import { brand } from "@/lib/content";
import ThemeToggle from "@/components/ThemeToggle";
import AlertPopups from "@/components/AlertPopups";

export default function Shell({ bizName, newOrders = 0, requests = 0, off = [], me, locked = false, children }: { locked?: boolean; bizName: string; me: { name: string; role: string; access?: Access }; newOrders?: number; requests?: number; off?: string[]; children: React.ReactNode }) {
  const shown = (i: { href: string; owner?: boolean }) => { const m = accessForPath(i.href); return (!locked || i.href === "/app/help" || i.href === "/app/billing") && (!i.owner || me.role === "owner") && (!m || canOpen(me, off, m)); };
  const path = usePathname();
  const here = accessForPath(path ?? "");
  const tab = useSearchParams().get("tab");
  const [open, setOpen] = useState(false);
  return (
    <div className={`app-shell${open ? " open" : ""}`}>
      <aside className="app-side">
        <Link href="/app" className="brand" onClick={() => setOpen(false)}>
          <span className="brand-stack"><BrandLogo tone="auto" height={26} /><small>{bizName}</small></span>
        </Link>
        <div className="app-who"><b>{me.name || "You"}</b><span className={`badge ${me.role === "owner" ? "o" : "b"}`}>{roleName(me.role)}</span></div>
        {NAV.map((g) => ({ ...g, items: g.items.filter((i) => shown(i)) })).filter((g) => g.items.length).map((g) => (
          <div key={g.title}>
            <h6>{g.title}</h6>
            {g.items.map((i) => (
              <Fragment key={i.href}>
              <Link href={i.href} onClick={() => setOpen(false)}
                className={(i.href === "/app" ? path === "/app" : path?.startsWith(i.href)) ? "on" : ""}>
                <span className="i"><NavIcon name={i.icon} /></span>{i.label}{i.soon && <span className="soon">SOON</span>}{i.href === "/app/orders" && newOrders > 0 && <span className="nbadge">{newOrders}</span>}{i.href === "/app/requests" && requests > 0 && <span className="nbadge">{requests}</span>}
              </Link>
              {i.sub && path?.startsWith(i.href) && <div className="app-sub">{i.sub.map((s, n) => (
                <Link key={s.tab} href={`${i.href}?tab=${s.tab}`} onClick={() => setOpen(false)} className={(tab ?? i.sub![0].tab) === s.tab || (n === 0 && tab === "expiry") ? "cur" : ""}>{s.label}</Link>
              ))}</div>}
              </Fragment>
            ))}
          </div>
        ))}
        <div style={{ marginTop: 18 }}><ThemeToggle /></div>
        <form action="/api/auth/logout" method="post">
          <button className="app-side-out"><span className="i"><NavIcon name="logout" /></span>Sign out</button>
        </form>
      </aside>
      <main className="app-main">
        <button className="app-btn sm app-menu" onClick={() => setOpen(!open)}>{open ? "Close menu" : "☰ Menu"}</button>
        {here && levelOf(me, here) === "view" && <ViewOnly label={accessLabel(here)} />}
        {children}
      </main>
      {!locked && <AlertPopups />}
    </div>
  );
}
