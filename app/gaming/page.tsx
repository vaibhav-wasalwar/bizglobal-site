import Link from "next/link";
import type { Metadata } from "next";
import LeadForm from "@/components/LeadForm";
import { gaming } from "@/lib/content";

export const metadata: Metadata = { title: "Gaming club software" };

export default function Gaming() {
  return (
    <>
      <section className="gaming">
        <div className="wrap">
          <div className="crumb"><Link href="/" className="link">Home</Link> / Gaming clubs</div>
          <div className="eyebrow">For gaming clubs</div>
          <h1>{gaming.title}</h1>
          <div className="g-grid">
            {gaming.features.map((f) => <div key={f.title} className="g-card"><h3>{f.title}</h3><p>{f.text}</p></div>)}
          </div>
          <Link href="/demo?product=Gaming%20club%20software" className="btn btn-primary">Book a free demo</Link>
        </div>
      </section>
      <section className="contact">
        <div className="wrap contact-grid">
          <div><h2>Want gaming club pricing?</h2><p className="lead">Leave your number and we&apos;ll share plans for your number of stations.</p></div>
          <div className="card"><LeadForm source="gaming" /></div>
        </div>
      </section>
    </>
  );
}
