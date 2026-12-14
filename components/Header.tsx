"use client";
import Link from "next/link";
import ProductIcon from "@/components/ProductIcon";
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
                  <ProductIcon p={p} />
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
        <button className="menu-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
          {open ? (
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <rect x="3.5" y="4" width="17" height="3" rx="1.5" />
              <rect x="3.5" y="10.5" width="17" height="3" rx="1.5" />
              <rect x="3.5" y="17" width="17" height="3" rx="1.5" />
            </svg>
          )}
        </button>
      </div>
    </header>
  );
}
