import Link from "next/link";
import ProductIcon from "@/components/ProductIcon";
import Plans from "@/components/Plans";
import Faq from "@/components/Faq";
import LeadForm from "@/components/LeadForm";
import ProductVisual from "@/components/ProductVisual";
import { gaming, industries, money, products, restaurantApp, steps, waLink } from "@/lib/content";
import { getPlans } from "@/lib/plans";

export const revalidate = 300; // re-read plans from Neon every 5 minutes

export default async function Home() {
  const { plans, addons } = await getPlans();
  const cheapest = Math.min(...products.map((p) => p.priceFrom));
  return (
    <>
      {/* Hero */}
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <h1>Everything your shop needs to grow, from {money(cheapest)} a month.</h1>
            <p className="lead">
              Get more Google reviews, bring customers back with a digital loyalty card, track staff attendance and
              salary, and take orders from a QR menu. Buy just the tool you need, or save with a plan.
            </p>
            <div className="btn-row">
              <Link href="#products" className="btn btn-primary">Pick a product</Link>
              <Link href="#plans" className="btn btn-ghost">See plans</Link>
            </div>
            <div className="trust">
              <span>Set up for you in 48 hours</span>
              <span>Pay monthly, cancel any month</span>
              <span>UPI, cards &amp; netbanking</span>
              <span>3-day free trial</span>
            </div>
          </div>
          <div>
            <div className="pick-label">Choose what you need</div>
            <div className="pick-grid">
              {products.map((p) => (
                <Link key={p.slug} href={`/${p.slug}`} className="pick" style={{ background: p.tint, color: p.accent }}>
                  <ProductIcon p={p} size={48} />
                  <h3>{p.name}</h3>
                  <p>{p.short}</p>
                  <div className="from">From <b>{money(p.priceFrom)}/month</b></div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Products */}
      <section id="products" style={{ paddingTop: 40 }}>
        <div className="wrap">
          <div className="center">
            <h2>Four tools. Buy one, or all of them.</h2>
            <p className="lead">Each one works on its own, on any phone. Start with what you need today and add more later.</p>
          </div>
          <div>
            {products.map((p) => (
              <div key={p.slug} className="feature">
                <ProductVisual p={p} />
                <div>
                  <h2 style={{ fontSize: "2rem" }}>{p.headline}</h2>
                  <ul className="ticks">{p.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
                  <div className="price-line"><b>{money(p.priceFrom)}</b>/month{p.priceNote ? ` for ${p.priceNote}` : ""}</div>
                  <div className="btn-row" style={{ alignItems: "center" }}>
                    <Link href={`/demo?product=${encodeURIComponent(p.name)}`} className="btn btn-primary">Buy {p.name}</Link>
                    <Link href={`/${p.slug}`} className="link">See how it works →</Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Steps */}
      <section style={{ paddingTop: 20 }}>
        <div className="wrap center">
          <h2>Up and running in two days</h2>
          <div className="steps" style={{ textAlign: "left" }}>
            {steps.map((s, i) => (
              <div key={s.title} className="step">
                <div className="step-n">{i + 1}</div>
                <h3>{s.title}</h3>
                <p className="muted" style={{ margin: 0 }}>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Restaurant app */}
      <section style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="app-band">
            <div>
              <div className="eyebrow">For restaurants <span className="tag">New</span></div>
              <h2>{restaurantApp.title}</h2>
              <p className="lead">{restaurantApp.text}</p>
              <div className="price-line">From <b>{money(restaurantApp.priceFrom)}</b>/month</div>
              <div className="btn-row">
                <Link href="/restaurant-app" className="btn btn-dark">See how it works</Link>
                <Link href="/demo?product=Restaurant%20app%20%2B%20delivery" className="btn btn-ghost">Book a free demo</Link>
              </div>
            </div>
            <ul className="ticks">{restaurantApp.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
        </div>
      </section>

      {/* Plans */}
      <section id="plans" className="plans-sec">
        <div className="wrap center">
          <h2>Need more than one?<br />A plan costs less.</h2>
          <p className="lead">Plans bundle the tools together for less than buying them separately. Pay yearly and get 2 months free.</p>
          <Plans plans={plans} addons={addons} />
        </div>
      </section>

      {/* Gaming */}
      <section id="gaming" className="gaming">
        <div className="wrap">
          <div className="eyebrow">For gaming clubs</div>
          <h2>{gaming.title}</h2>
          <div className="g-grid">
            {gaming.features.map((f) => (
              <div key={f.title} className="g-card"><h3>{f.title}</h3><p>{f.text}</p></div>
            ))}
          </div>
          <Link href="/gaming" className="link">See everything for gaming clubs →</Link>
        </div>
      </section>

      {/* Industries */}
      <section>
        <div className="wrap center">
          <h2>Built for your kind of business</h2>
          <div className="ind">
            {industries.map((i) => <Link key={i.slug} href={`/for/${i.slug}`}>{i.name}</Link>)}
          </div>
        </div>
      </section>

      <Faq />

      {/* Contact */}
      <section id="contact" className="contact">
        <div className="wrap contact-grid">
          <div>
            <h2>Not sure what you need?</h2>
            <p className="lead">Tell us about your business on WhatsApp, or leave your number. We&apos;ll suggest the right tool and you only pay for what helps.</p>
            <div className="btn-row">
              <a href={waLink()} target="_blank" rel="noopener" className="btn btn-green">Chat on WhatsApp</a>
              <Link href="/demo" className="btn btn-ghost">Book a free demo</Link>
            </div>
            <p className="muted" style={{ marginTop: 18, fontSize: 14.5 }}>We usually reply within an hour during working hours.</p>
          </div>
          <div className="card"><LeadForm source="home-contact" /></div>
        </div>
      </section>
    </>
  );
}
