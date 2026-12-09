import Link from "next/link";
import type { Metadata } from "next";
import DemoForm from "@/components/DemoForm";
import { waLink } from "@/lib/content";

export const metadata: Metadata = { title: "Book a free demo" };

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  return (
    <section className="page-hero" style={{ paddingBottom: 88 }}>
      <div className="wrap contact-grid">
        <div>
          <div className="crumb"><Link href="/">Home</Link> / Book a demo</div>
          <h1>Book a free 15-minute demo</h1>
          <p className="lead">Pick a time that suits you. We&apos;ll call on WhatsApp video or a normal phone call and show you exactly how it works for your business.</p>
          <div className="card" style={{ marginTop: 28 }}>
            <h3>Not sure what you need?</h3>
            <p className="muted">Message us on WhatsApp and we&apos;ll point you to the right tool.</p>
            <a href={waLink()} target="_blank" rel="noopener" className="btn btn-green">Chat on WhatsApp</a>
          </div>
        </div>
        <div className="card"><DemoForm defaultProduct={product} /></div>
      </div>
    </section>
  );
}
