"use client";
import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { brand } from "@/lib/content";
import ThemeToggle from "@/components/ThemeToggle";

const NAV = [
  { href: "/me", label: "My cards", icon: "▭" },
  { href: "/me/memberships", label: "Memberships", icon: "◷" },
  { href: "/me/offers", label: "Offers", icon: "🏷" },
  { href: "/me/visits", label: "My visits", icon: "📈" },
  { href: "/me/profile", label: "My profile", icon: "👤" },
];

export default function MeShell({ name, phone, children }: { name: string; phone: string; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <div className={`app-shell me-shell${open ? " open" : ""}`}>
      <aside className="app-side">
        <Link href="/me" className="brand" onClick={() => setOpen(false)}>
          <span className="brand-stack"><BrandLogo tone="auto" height={26} /><small>My rewards</small></span>
        </Link>
        <nav style={{ marginTop: 8 }}>
          {NAV.map((i) => (
            <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
              className={(i.href === "/me" ? path === "/me" : path?.startsWith(i.href)) ? "on" : ""}>
              <span className="i">{i.icon}</span>{i.label}
            </Link>
          ))}
          <ThemeToggle className="side-link" />
          <form action="/api/auth/logout" method="post">
            <button className="side-link"><span className="i">⇥</span>Sign out</button>
          </form>
        </nav>
        <div className="me-who">
          <b>Welcome{name ? `, ${name}` : ""}</b>
          <span>{phone}</span>
        </div>
      </aside>
      <main className="app-main">
        <button className="app-btn sm app-menu" onClick={() => setOpen(!open)}>{open ? "Close menu" : "☰ Menu"}</button>
        {children}
      </main>
    </div>
  );
}
