import { getTenant } from "@/lib/tenant";
import { TERMS, CONFIDENTIALITY_VERSION } from "@/lib/confidentiality";
import { acknowledge } from "./actions";

const ERR: Record<string, string> = {
  name: "Enter your first name and surname.",
  id: "Enter a valid 13-digit South African ID number.",
  agree: "Tick the box to accept the terms.",
  rate: "Too many attempts from this connection. Try again later.",
};

export default async function Acknowledge({ params, searchParams }: { params: { tenant: string }; searchParams: { next?: string; e?: string; name?: string } }) {
  const t = await getTenant(params.tenant);
  return (
    <main className="page wrap">
      <div className="narrow stack" style={{ maxWidth: 560 }}>
        <div className="row" style={{ gap: 12 }}>
          {t.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.logoUrl} alt="" style={{ width: 52, height: 52, borderRadius: "50%", background: "#fff" }} />
          )}
          <div className="stack-s" style={{ gap: 0 }}>
            <span className="eyebrow">Confidential</span>
            <h1 style={{ fontSize: 26 }}>Before you view this</h1>
          </div>
        </div>
        <p>
          This platform for {t.name} was built by The Footprint Dev Tech and is confidential. To continue, confirm who you are and accept the
          confidentiality terms: you'll keep what you see private, and you won't copy it or use its ideas to build or commission something similar.
        </p>
        <details className="panel">
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Read the full terms</summary>
          <div className="stack" style={{ marginTop: 12, maxHeight: 340, overflowY: "auto" }}>
            {TERMS.map((s) => (
              <section key={s.heading} className="stack-s">
                <h3>{s.heading}</h3>
                {s.body.map((p, i) => <p key={i} className="small">{p}</p>)}
              </section>
            ))}
          </div>
        </details>
        {searchParams.e && <p className="flash bad">{ERR[searchParams.e] ?? "Check your details and try again."}</p>}
        <form action={acknowledge.bind(null, t.slug)} className="stack">
          <input type="hidden" name="next" value={searchParams.next ?? ""} />
          <label className="f">Full name<input id="name" name="name" type="text" autoComplete="name" defaultValue={searchParams.name ?? ""} required /></label>
          <label className="f">SA ID number <span className="hint">Stored encrypted, only as a record of who accepted.</span>
            <input id="idNumber" name="idNumber" type="text" inputMode="numeric" maxLength={13} className="mono" required /></label>
          <label className="opt">
            <input id="agree" name="agree" type="checkbox" />
            <span className="small">I agree to the Confidentiality and Non-circumvention Terms of The Footprint Dev Tech (version {CONFIDENTIALITY_VERSION}). I understand this is binding on me and on the business I represent.</span>
          </label>
          <button className="btn" type="submit">Accept and continue</button>
        </form>
        <p className="muted small">If you don't agree, close this page.</p>
      </div>
    </main>
  );
}
