import type { Metadata } from "next";
import { brand } from "@/lib/content";

export const metadata: Metadata = { title: "Privacy policy" };

// PLACEHOLDER: have this reviewed and replaced with your actual policy.
export default function Privacy() {
  return (
    <section className="page-hero" style={{ paddingBottom: 88 }}>
      <div className="wrap" style={{ maxWidth: 780 }}>
        <h1>Privacy policy</h1>
        <p className="muted">This is placeholder text. Replace it with your own policy before going live.</p>
        <h3>What we collect</h3>
        <p>When you book a demo or request a call back, we store the details you enter (name, business, phone, city and your message) so we can contact you.</p>
        <h3>How we use it</h3>
        <p>We use your details only to respond to your request and to provide our services. We never sell your data.</p>
        <h3>Contact</h3>
        <p>To see or delete your data, email {brand.email}.</p>
      </div>
    </section>
  );
}
