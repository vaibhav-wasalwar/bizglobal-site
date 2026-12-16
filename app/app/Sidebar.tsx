"use client";
import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";
import { usePathname, useSearchParams } from "next/navigation";
import { Fragment, useState } from "react";
import { NAV } from "./nav";
import { moduleForPath } from "@/lib/modules";
import { NavIcon } from "./icons";
import { brand } from "@/lib/content";
import ThemeToggle from "@/components/ThemeToggle";
import AlertPopups from "@/components/AlertPopups";

export default function Shell({ bizName, newOrders = 0, requests = 0, off = [], children }: { bizName: string; newOrders?: number; requests?: number; off?: string[]; children: React.ReactNode }) {
  const shown = (href: string) => { const m = moduleForPath(href); return !m || !off.includes(m); };
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  const [open, setOpen] = useState(false);
  return (
    <div className={`app-shell${open ? " open" : ""}`}>
      <aside className="app-side">
        <Link href="/app" className="brand" onClick={() => setOpen(false)}>
          <span className="brand-stack"><BrandLogo tone="auto" height={26} /><small>{bizName}</small></span>
        </Link>
        {NAV.map((g) => ({ ...g, items: g.items.filter((i) => shown(i.href)) })).filter((g) => g.items.length).map((g) => (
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
        {children}
      </main>
      <AlertPopups />
    </div>
  );
}
