import Link from "next/link";
import type { Metadata } from "next";
import LeadForm from "@/components/LeadForm";
import { money, restaurantApp } from "@/lib/content";

export const metadata: Metadata = { title: "Restaurant ordering app" };

export default function RestaurantApp() {
  return (
    <section className="page-hero" style={{ paddingBottom: 88 }}>
      <div className="wrap contact-grid">
        <div>
          <div className="crumb"><Link href="/">Home</Link> / Restaurant app</div>
          <div className="eyebrow">For restaurants <span className="tag">New</span></div>
          <h1>{restaurantApp.title}</h1>
          <p className="lead">{restaurantApp.text}</p>
          <ul className="ticks">{restaurantApp.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
          <div className="price-line">From <b>{money(restaurantApp.priceFrom)}</b>/month</div>
          <Link href="/demo?product=Restaurant%20app%20%2B%20delivery" className="btn btn-primary">Book a free demo</Link>
        </div>
        <div className="card">
          <h3>Get a call back</h3>
          <LeadForm source="restaurant-app" />
        </div>
      </div>
    </section>
  );
}
