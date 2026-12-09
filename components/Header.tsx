"use client";
import Link from "next/link";
import { useState } from "react";
import Logo from "./Logo";
import { brand, money, products } from "@/lib/content";

export default function Header() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const loginHref = brand.dashboardUrl || "/login";
  return (
    <header className={`top${open ? " open" : ""}`}>
      <a href="#main" className="skip">Skip to content</a>
      <div className="wrap">
        <Logo />
        <nav className="nav" aria-label="Main">
          <div className="dd">
            <button aria-haspopup="true">Products ▾</button>
            <div className="dd-panel">
              {products.map((p) => (
                <Link key={p.slug} href={`/${p.slug}`} className="dd-item" onClick={close}>
                  <span className="ico" style={{ background: p.accent }}>{p.icon}</span>
                  <span>
                    <b>{p.name}</b>
                    <span>From {money(p.priceFrom)}/month</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
          <Link href="/restaurant-app" onClick={close}>Restaurant app</Link>
          <Link href="/#plans" onClick={close}>Plans</Link>
          <Link href="/gaming" onClick={close}>Gaming clubs</Link>
          <Link href="/#faq" onClick={close}>FAQ</Link>
          <Link href={loginHref} onClick={close}>Login</Link>
        </nav>
        <div className="nav-cta">
          <Link href="/demo" className="btn btn-ghost">Book a demo</Link>
          <Link href="/#plans" className="btn btn-primary">See prices</Link>
        </div>
        <button className="menu-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Close" : "Menu"}
        </button>
      </div>
    </header>
  );
}
