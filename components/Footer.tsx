import Link from "next/link";
import Logo from "./Logo";
import { brand, industries, products } from "@/lib/content";

export default function Footer() {
  const loginHref = brand.dashboardUrl || "/login";
  return (
    <footer>
      <div className="wrap">
        <div className="f-grid">
          <div>
            <Logo tone="light" />
            <p style={{ marginTop: 16 }}>{brand.footerBlurb}</p>
          </div>
          <div>
            <h4>Products</h4>
            <ul>
              {products.map((p) => <li key={p.slug}><Link href={`/${p.slug}`}>{p.name}</Link></li>)}
              <li><Link href="/gaming">Gaming club software</Link></li>
              <li><Link href="/restaurant-app">Restaurant app + delivery</Link></li>
            </ul>
          </div>
          <div>
            <h4>Who it&apos;s for</h4>
            <ul>
              {industries.map((i) => <li key={i.slug}><Link href={`/for/${i.slug}`}>{i.name}</Link></li>)}
            </ul>
          </div>
          <div>
            <h4>Company</h4>
            <ul>
              <li><Link href="/#plans">Plans &amp; prices</Link></li>
              <li><Link href="/#faq">FAQ</Link></li>
              <li><Link href="/#contact">Contact</Link></li>
              <li><a href={brand.agencyUrl}>{brand.agencyName}</a></li>
              <li><Link href="/privacy">Privacy policy</Link></li>
            </ul>
          </div>
          <div>
            <h4>Already a client?</h4>
            <ul>
              <li><Link href={loginHref}>Login to dashboard</Link></li>
              <li><Link href="/demo">Book a demo</Link></li>
            </ul>
          </div>
        </div>
        <div className="copy">© {new Date().getFullYear()} {brand.name}. All rights reserved.</div>
      </div>
    </footer>
  );
}
