import { getTenant } from "@/lib/tenant";
import { requireStaff } from "@/lib/auth";
import { holderLabel } from "@/components/PlanTable";
import { saveSettings } from "../../actions";

export default async function Settings({ params, searchParams }: { params: { tenant: string }; searchParams: { ok?: string } }) {
  const t = await getTenant(params.tenant);
  await requireStaff(t.id, t.slug, ["OWNER"]);
  const text = (name: keyof typeof t, label: string, hint?: string) => (
    <label className="f">{label}{hint && <span className="hint">{hint}</span>}<input id={String(name)} name={String(name)} type="text" defaultValue={String(t[name] ?? "")} /></label>
  );
  return (
    <form action={saveSettings.bind(null, t.slug)} className="narrow stack">
      <h1>Settings</h1>
      {searchParams.ok && <p className="flash">Settings saved. Your sign-up pages are updated.</p>}
      <section className="panel stack">
        <h3>Brand</h3>
        {text("name", "Funeral home name")}
        {text("tagline", "Tagline")}
        {text("heroNote", "Highlight", "A short line shown at the top of the public page")}
        {text("logoUrl", "Logo address", "e.g. /brands/your-logo.png")}
        <div className="grid2">
          <label className="f">Main colour<input id="brandColor" name="brandColor" type="color" defaultValue={t.brandColor} style={{ height: 44, padding: 4 }} /></label>
          <label className="f">Accent colour<input id="accentColor" name="accentColor" type="color" defaultValue={t.accentColor} style={{ height: 44, padding: 4 }} /></label>
        </div>
      </section>
      <section className="panel stack">
        <h3>Contact details</h3>
        <div className="grid2">{text("phone", "Office phone")}{text("whatsapp", "WhatsApp line")}{text("email", "Email")}{text("website", "Website")}</div>
        {text("address", "Head office address")}
        {text("emergencyPhone", "Emergency number", "Shown on the public page and when reporting a death")}
        <label className="f">Branches <span className="hint">One per line. Members choose their nearest at sign-up. Leave empty if you have one office.</span>
          <textarea id="branches" name="branches" rows={6} defaultValue={t.branches.join("\n")} />
        </label>
        <div className="grid2">{text("underwriter", "Underwriter")}{text("fspNumber", "Underwriter's FSP number")}</div>
        {text("licenceNote", "Your licence line", "e.g. An authorised financial services provider, FSP 12345")}
      </section>
      <section className="panel stack">
        <h3>Rules and payments</h3>
        <div className="grid2">
          <label className="f">Waiting period (months)<input id="waitingMonths" name="waitingMonths" type="number" min={0} max={24} defaultValue={t.waitingMonths} /></label>
          <label className="f">Days before a premium counts as missed<input id="graceDays" name="graceDays" type="number" min={1} max={31} defaultValue={t.graceDays} /></label>
          <label className="f">Card gateway<select id="cardGateway" name="cardGateway" defaultValue={t.cardGateway}><option value="PAYFAST">PayFast</option><option value="PAYSTACK">Paystack</option></select></label>
        </div>
        <div className="row small">
          {[["DEBICHECK", "Debit order"], ["CARD", "Card"], ["EFT", "Instant EFT"], ["CASH", "Cash"]].map(([m, l]) => (
            <label key={m} className="row" style={{ gap: 6 }}><input type="checkbox" name={`m_${m}`} defaultChecked={t.enabledMethods.includes(m as "CARD")} /> {l}</label>
          ))}
        </div>
      </section>
      <section className="panel stack">
        <h3>Monthly premiums (R)</h3>
        {t.plans.map((p) => (
          <div key={p.id} className="stack-s">
            <b>{p.name}</b>
            {p.tiers.map((x) => (
              <div key={x.id} className="row between small">
                <span>{x.familyPremiumCents != null ? "Main member" : holderLabel(p)}, {x.minAge}–{x.maxAge >= 100 ? "+" : x.maxAge}</span>
                <span className="row" style={{ gap: 6 }}>
                  <label className="row" style={{ gap: 4 }}>{x.familyPremiumCents != null && <span className="muted">Individual</span>}
                    <input id={`tier_${x.id}`} name={`tier_${x.id}`} type="number" step="5" min={0} defaultValue={(x.premiumCents / 100).toFixed(0)} style={{ maxWidth: 100 }} /></label>
                  {x.familyPremiumCents != null && (
                    <label className="row" style={{ gap: 4 }}><span className="muted">Family</span>
                      <input id={`ftier_${x.id}`} name={`ftier_${x.id}`} type="number" step="5" min={0} defaultValue={(x.familyPremiumCents / 100).toFixed(0)} style={{ maxWidth: 100 }} /></label>
                  )}
                </span>
              </div>
            ))}
            {p.extendedAddOnCents > 0 && (
              <label className="row between small">Extended family add-on
                <input id={`ext_${p.id}`} name={`ext_${p.id}`} type="number" step="5" min={0} defaultValue={(p.extendedAddOnCents / 100).toFixed(0)} style={{ maxWidth: 100 }} />
              </label>
            )}
          </div>
        ))}
        <p className="note">New premiums apply to new sign-ups. Existing members keep their premium.</p>
      </section>
      <section className="panel stack" id="confidentiality">
        <h3>Confidentiality gate</h3>
        <label className="opt">
          <input id="requireNda" name="requireNda" type="checkbox" defaultChecked={t.requireNda} />
          <span className="stack-s" style={{ gap: 2 }}>
            <b>Ask visitors to accept the confidentiality terms</b>
            <span className="muted small">Anyone opening your public pages, sign-up or member portal first gives their name and ID number and accepts the terms. Use this while showing the platform. Switch it off when real members start joining.</span>
          </span>
        </label>
      </section>
      <section className="panel stack" id="commission">
        <h3>Agent commission</h3>
        <p className="muted small">Leave a box at 0 if you don't pay that part. These rules apply to the commission report under Agents.</p>
        <div className="grid2">
          <label className="f">Upfront on new policies <span className="hint">Times the monthly premium, paid when the first premium comes in. e.g. 2 = two months' premium</span>
            <input id="commissionUpfront" name="commissionUpfront" type="number" step="0.25" min={0} max={24} defaultValue={t.commissionUpfrontBps / 10000} /></label>
          <label className="f">Ongoing <span className="hint">Percent of every premium collected on the agent's policies</span>
            <input id="commissionMonthly" name="commissionMonthly" type="number" step="0.5" min={0} max={100} defaultValue={t.commissionMonthlyBps / 100} /></label>
          <label className="f">Clawback period (months) <span className="hint">Upfront commission is taken back if the policy lapses within this time</span>
            <input id="commissionClawbackMonths" name="commissionClawbackMonths" type="number" min={0} max={36} defaultValue={t.commissionClawbackMonths} /></label>
        </div>
      </section>
      <section className="panel stack">
        <h3>Benefits</h3>
        <label className="f">One per line<textarea id="benefits" name="benefits" rows={12} defaultValue={t.benefits.map((b) => b.label).join("\n")} /></label>
      </section>
      <button className="btn" type="submit">Save settings</button>
    </form>
  );
}
