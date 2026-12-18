import type { Metadata } from "next";
import { CONFIDENTIALITY_VERSION, TERMS } from "@/lib/confidentiality";

export const metadata: Metadata = { title: "Confidentiality Terms", robots: { index: false, follow: false } };

export default function ConfidentialityPage() {
  return (
    <main className="page wrap">
      <article className="narrow stack">
        <div className="stack-s">
          <span className="eyebrow">The Footprint Dev Tech</span>
          <h1>Confidentiality and non-circumvention terms</h1>
          <p className="muted small">Version {CONFIDENTIALITY_VERSION}. These apply to anyone who uses this platform as staff, an agent, an owner or in a demonstration.</p>
        </div>
        {TERMS.map((s) => (
          <section key={s.heading} className="stack-s">
            <h3>{s.heading}</h3>
            {s.body.map((p, i) => <p key={i}>{p}</p>)}
          </section>
        ))}
      </article>
    </main>
  );
}
