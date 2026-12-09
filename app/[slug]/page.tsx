import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import ProductVisual from "@/components/ProductVisual";
import Faq from "@/components/Faq";
import { money, products } from "@/lib/content";

export const dynamicParams = false;
export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = products.find((x) => x.slug === slug);
  return p ? { title: p.name, description: p.short } : {};
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = products.find((x) => x.slug === slug);
  if (!p) notFound();
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <div className="crumb"><Link href="/">Home</Link> / {p.name}</div>
          <div className="feature" style={{ padding: 0 }}>
            <div>
              <div className="eyebrow">{p.name}</div>
              <h1>{p.headline}</h1>
              <p className="lead">{p.short}</p>
              <ul className="ticks">{p.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
              <div className="price-line"><b>{money(p.priceFrom)}</b>/month{p.priceNote ? ` for ${p.priceNote}` : ""}</div>
              <div className="btn-row">
                <Link href={`/demo?product=${encodeURIComponent(p.name)}`} className="btn btn-primary">Buy {p.name}</Link>
                <Link href="/#plans" className="btn btn-ghost">See plans</Link>
              </div>
            </div>
            <ProductVisual p={p} />
          </div>
        </div>
      </section>
      <section>
        <div className="wrap center">
          <h2>How it works</h2>
          <div className="steps" style={{ textAlign: "left" }}>
            {p.steps.map((s, i) => (
              <div key={s.title} className="step">
                <div className="step-n" style={{ background: p.accent }}>{i + 1}</div>
                <h3>{s.title}</h3>
                <p className="muted" style={{ margin: 0 }}>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <Faq />
    </>
  );
}
