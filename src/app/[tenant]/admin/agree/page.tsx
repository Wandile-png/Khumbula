import { getTenant } from "@/lib/tenant";
import { requireStaff } from "@/lib/auth";
import { Masthead } from "@/components/Masthead";
import { CONFIDENTIALITY_VERSION, TERMS } from "@/lib/confidentiality";
import { acceptConfidentiality, staffLogout } from "../actions";

export default async function Agree({ params, searchParams }: { params: { tenant: string }; searchParams: { e?: string } }) {
  const t = await getTenant(params.tenant);
  await requireStaff(t.id, t.slug, undefined, { skipAgreement: true });
  return (
    <>
      <Masthead tenant={t} />
      <main className="page wrap">
        <div className="narrow stack">
          <div className="stack-s">
            <span className="eyebrow">Before you continue</span>
            <h1>Confidentiality agreement</h1>
            <p className="muted">This platform belongs to The Footprint Dev Tech. Please read and accept these terms to use it. In short: keep everything you see secret, don't copy it or use the idea to build something similar, and don't go around The Footprint.</p>
          </div>
          <div className="panel stack" style={{ maxHeight: 380, overflowY: "auto" }}>
            {TERMS.map((s) => (
              <section key={s.heading} className="stack-s">
                <h3>{s.heading}</h3>
                {s.body.map((p, i) => <p key={i} className="small">{p}</p>)}
              </section>
            ))}
          </div>
          {searchParams.e && <p className="flash bad">Tick the box to accept the terms, or sign out.</p>}
          <form action={acceptConfidentiality.bind(null, t.slug)} className="stack">
            <label className="opt">
              <input id="agree" name="agree" type="checkbox" />
              <span className="small">I have read and agree to the Confidentiality and Non-circumvention Terms (version {CONFIDENTIALITY_VERSION}). I will keep the platform and everything I see on it confidential, and I will not copy it or use its ideas to build or commission a similar product.</span>
            </label>
            <div className="row">
              <button className="btn" type="submit">I agree, continue</button>
              <a className="muted small" href="/confidentiality" target="_blank" rel="noreferrer">Open the terms in a new tab</a>
            </div>
          </form>
          <form action={staffLogout.bind(null, t.slug)}><button className="btn ghost sm" type="submit">I don't agree, sign out</button></form>
        </div>
      </main>
    </>
  );
}
