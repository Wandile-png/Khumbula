import Link from "next/link";
import { getTenant } from "@/lib/tenant";
import { Footer, Masthead } from "@/components/Masthead";
import { PlanTable } from "@/components/PlanTable";
import { formatRand } from "@/lib/money";

type GroupRow = { option: string; lives: string; coverCents: number; premiumCents?: number | null };

export default async function TenantHome({ params, searchParams }: { params: { tenant: string }; searchParams: { agent?: string } }) {
  const t = await getTenant(params.tenant);
  const ag = searchParams.agent ? `agent=${encodeURIComponent(searchParams.agent)}` : "";
  return (
    <>
      <Masthead tenant={t} active="join" />
      <main className="page wrap">
        <div className="narrow stack">
          <div className="hero">
            {t.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.logoUrl} alt={`${t.name} logo`} style={{ width: 120, height: 120, borderRadius: "50%", background: "#fff", alignSelf: "flex-start" }} />
            )}
            {t.heroNote && <span className="pill">{t.heroNote}</span>}
            <p className="tag">{t.tagline}</p>
            <p className="small" style={{ opacity: 0.8 }}>Choose a plan, add your family and pay by debit order, card, EFT or cash. It takes about five minutes.</p>
            <div className="row" style={{ marginTop: 6 }}>
              <Link className="btn" href={`/${t.slug}/join${ag ? `?${ag}` : ""}`} style={{ background: "var(--accent)", color: "#16130F" }}>Get cover now</Link>
              <Link className="btn ghost" href={`/${t.slug}/portal`} style={{ color: "var(--onbrand)", borderColor: "color-mix(in srgb, var(--onbrand) 30%, transparent)" }}>I'm already a member</Link>
            </div>
          </div>
          {t.emergencyPhone && (
            <div className="emerg"><span className="small muted">Emergency, day or night</span><b>{t.emergencyPhone}</b></div>
          )}
          <h2 style={{ fontStyle: "italic", fontSize: 26 }}>Our Funeral Plans</h2>
          {t.plans.map((p) => (
            <div key={p.id} className="plan" style={{ cursor: "default" }}>
              <PlanTable plan={p} />
              <div className="pick" style={{ justifyContent: "flex-end" }}>
                <Link className="btn sm" href={`/${t.slug}/join?plan=${p.code}${ag ? `&${ag}` : ""}`}>Choose {p.name}</Link>
              </div>
            </div>
          ))}
          {Array.isArray(t.groupSchemes) && (t.groupSchemes as unknown as GroupRow[]).length > 0 && (
            <section className="panel stack">
              <h2 style={{ fontStyle: "italic" }}>Group schemes</h2>
              <p className="muted small">For societies, churches, stokvels and employers. Call {t.phone || "us"} for a quote.</p>
              <div className="covertable"><table className="num" style={{ minWidth: 0 }}>
                <thead><tr><th>Option</th><th>Insured lives</th><th>Cover</th><th>Premium</th></tr></thead>
                <tbody>
                  {(t.groupSchemes as unknown as GroupRow[]).map((g, i) => (
                    <tr key={i}><td>{g.option}</td><td>{g.lives}</td><td>{formatRand(g.coverCents, { whole: true })}</td><td>{g.premiumCents ? formatRand(g.premiumCents) : ""}</td></tr>
                  ))}
                </tbody>
              </table></div>
            </section>
          )}
          <section className="panel stack">
            <h2 style={{ fontStyle: "italic" }}>Our Benefits</h2>
            <ul className="benefits">{t.benefits.map((b) => <li key={b.id}>{b.label}</li>)}</ul>
            <p className="note">{t.waitingMonths} months waiting period applicable for all plans. Accidental death is covered from your first paid premium.</p>
          </section>
        </div>
      </main>
      <Footer tenant={t} />
    </>
  );
}
