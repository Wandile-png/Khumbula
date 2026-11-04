import { formatRand } from "@/lib/money";
import { asCoverTable } from "@/lib/rules";

type PlanWithTiers = {
  code: string; name: string; description: string; coversSpouse: boolean; maxChildren: number; maxChildAge: number; maxExtended: number;
  extendedAddOnCents?: number; extMinAge?: number; extMaxAge?: number; cover?: unknown;
  tiers: { id: string; minAge: number; maxAge: number; premiumCents: number; familyPremiumCents?: number | null }[];
};

export function holderLabel(p: PlanWithTiers) {
  if (p.maxExtended) return `Policy holder + ${p.maxExtended} ext`;
  if (p.coversSpouse) return "Policy holder & spouse";
  return "Policy holder";
}

const ages = (a: number, b: number) => (b >= 100 ? `${a}+` : `${a} – ${b}`);

/** A plan as a brochure-style card: name and starting price, the premium table, and (when known) what each person is covered for. */
export function PlanTable({ plan, showCover = true }: { plan: PlanWithTiers; showCover?: boolean }) {
  const from = Math.min(...plan.tiers.map((t) => t.premiumCents));
  const familyPricing = plan.tiers.some((t) => t.familyPremiumCents != null && t.familyPremiumCents !== t.premiumCents);
  const cover = asCoverTable(plan.cover);
  const extAges = (plan.extMinAge ?? 0) > 0 || (plan.extMaxAge ?? 120) < 120;
  return (
    <>
      <div className="band">
        <span>{plan.name.toUpperCase()}</span>
        <span className="price">{formatRand(from, { whole: true })}<span style={{ fontSize: 12 }}>/pm</span></span>
      </div>
      {familyPricing ? (
        <div className="tt num">
          <div className="th"><span>Main member age</span><span>Individual</span><span>Family</span></div>
          {plan.tiers.map((t) => (
            <div className="tr" key={t.id}><span>{ages(t.minAge, t.maxAge)} years</span><span>{formatRand(t.premiumCents)}</span><span>{formatRand(t.familyPremiumCents ?? t.premiumCents)}</span></div>
          ))}
          {plan.maxExtended > 0 && plan.extendedAddOnCents ? (
            <div className="tr"><span>Up to {plan.maxExtended} ext. family{extAges ? ` (${plan.extMinAge}–${plan.extMaxAge})` : ""}</span><span /><span>+ {formatRand(plan.extendedAddOnCents)}</span></div>
          ) : null}
        </div>
      ) : (
        <div className="tt num">
          <div className="th"><span>Main member</span><span>Age</span><span>Premium</span></div>
          {plan.tiers.map((t) => (
            <div className="tr" key={t.id}><span>{holderLabel(plan)}</span><span>{ages(t.minAge, t.maxAge)} years</span><span>{formatRand(t.premiumCents)}</span></div>
          ))}
          {plan.maxChildren > 0 && <div className="tr"><span>Children</span><span>0 – {plan.maxChildAge} years</span><span className="muted">Included</span></div>}
        </div>
      )}
      {plan.description && <p className="muted small" style={{ padding: "10px 14px 0" }}>{plan.description}</p>}
      {showCover && cover && (
        <details className="coverwrap">
          <summary>What each person is covered for</summary>
          <div className="covertable"><table className="num">
            <thead><tr><th></th><th>Funeral fund</th><th>Pre-funeral fund</th>{cover.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {cover.rows.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td>{formatRand(r.fundCents, { whole: true })}</td>
                  <td>{r.preCents ? formatRand(r.preCents, { whole: true }) : <span className="no">No</span>}</td>
                  {r.cells.map((c, i) => <td key={i}>{c === "Y" ? <span className="yes">Yes</span> : c === "N" ? <span className="no">No</span> : c}</td>)}
                </tr>
              ))}
            </tbody>
          </table></div>
        </details>
      )}
    </>
  );
}
