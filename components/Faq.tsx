import { faqs } from "@/lib/content";

export default function Faq() {
  return (
    <section id="faq">
      <div className="wrap center">
        <h2>Questions owners ask us</h2>
        <div className="faq" style={{ textAlign: "left" }}>
          {faqs.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
