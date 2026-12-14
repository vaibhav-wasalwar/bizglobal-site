import Link from "next/link";
import ProductIcon from "@/components/ProductIcon";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { industries, money, products } from "@/lib/content";

export const dynamicParams = false;
export function generateStaticParams() {
  return industries.map((i) => ({ industry: i.slug }));
}
export async function generateMetadata({ params }: { params: Promise<{ industry: string }> }): Promise<Metadata> {
  const { industry } = await params;
  const i = industries.find((x) => x.slug === industry);
  return i ? { title: `For ${i.name}` } : {};
}

export default async function IndustryPage({ params }: { params: Promise<{ industry: string }> }) {
  const { industry } = await params;
  const i = industries.find((x) => x.slug === industry);
  if (!i) notFound();
  return (
    <section className="page-hero" style={{ paddingBottom: 88 }}>
      <div className="wrap">
        <div className="crumb"><Link href="/">Home</Link> / {i.name}</div>
        <h1>Growth tools for {i.name.toLowerCase()}</h1>
        <p className="lead">{i.pitch}</p>
        <div className="pick-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", marginTop: 32 }}>
          {products.map((p) => (
            <Link key={p.slug} href={`/${p.slug}`} className="pick" style={{ background: p.tint, color: p.accent }}>
              <ProductIcon p={p} size={48} />
              <h3>{p.name}</h3>
              <p>{p.short}</p>
              <div className="from">From <b>{money(p.priceFrom)}/month</b></div>
            </Link>
          ))}
        </div>
        <div className="btn-row" style={{ marginTop: 32 }}>
          <Link href="/demo" className="btn btn-primary">Book a free demo</Link>
          <Link href="/#plans" className="btn btn-ghost">See plans</Link>
        </div>
      </div>
    </section>
  );
}
