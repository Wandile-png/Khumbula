import Link from "next/link";
import { getTenant } from "@/lib/tenant";
import { requireStaff } from "@/lib/auth";
import { formatRand } from "@/lib/money";
import { monthRange } from "@/lib/commission";
import { currentMonth, loadCommission, monthLabel, recentMonths } from "@/lib/commission-data";

export default async function Commission({ params, searchParams }: { params: { tenant: string }; searchParams: { month?: string } }) {
  const t = await getTenant(params.tenant);
  const s = await requireStaff(t.id, t.slug, ["OWNER", "ADMIN"]);
  const month = searchParams.month && monthRange(searchParams.month) ? searchParams.month : currentMonth();
  const { rules, rows, configured } = await loadCommission(t.id, month);
  const total = rows.reduce((a, r) => a + r.totalCents, 0);
  const isCurrent = month === currentMonth();

  return (
    <div className="stack">
      <div className="row between">
        <div className="stack-s" style={{ gap: 2 }}><span className="eyebrow">Agents</span><h1>Commission</h1></div>
        <div className="row">
          <form className="row" action={`/${t.slug}/admin/agents/commission`}>
            <select id="month" name="month" defaultValue={month} aria-label="Month" style={{ width: "auto" }}>
              {recentMonths().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
            <button className="btn ghost sm" type="submit">Show</button>
          </form>
          <a className="btn sm" href={`/api/${t.slug}/commission?month=${month}`}>Download for payroll</a>
        </div>
      </div>

      {!configured ? (
        <p className="flash bad">No commission rules are set yet, so everything below shows R 0. {s.role === "OWNER" ? <Link href={`/${t.slug}/admin/settings#commission`}>Set them in Settings</Link> : "Ask the owner to set them in Settings."}</p>
      ) : (
        <p className="note">
          Rules: {rules.upfrontBps ? `${(rules.upfrontBps / 10000).toFixed(2).replace(/\.?0+$/, "")}× the monthly premium when a new policy's first premium is paid` : "no upfront commission"}
          {" · "}{rules.monthlyBps ? `${(rules.monthlyBps / 100).toFixed(2).replace(/\.?0+$/, "")}% of every premium collected` : "no ongoing commission"}
          {rules.upfrontBps ? ` · upfront taken back if the policy lapses within ${rules.clawbackMonths} months` : ""}.
          {isCurrent ? " This month isn't over yet, so figures will still change." : ""}
        </p>
      )}

      <div className="kpis">
        <div className="kpi"><b>{formatRand(total, { whole: true })}</b><span>Total commission, {monthLabel(month)}</span></div>
        <div className="kpi"><b>{rows.reduce((a, r) => a + r.newPolicies, 0)}</b><span>New policies paid</span></div>
        <div className="kpi"><b>{formatRand(rows.reduce((a, r) => a + r.collectedCents, 0), { whole: true })}</b><span>Premiums collected on agents' policies</span></div>
        <div className="kpi"><b style={{ color: "var(--warn)" }}>{formatRand(-rows.reduce((a, r) => a + r.clawbackCents, 0), { whole: true })}</b><span>Clawed back</span></div>
      </div>

      <div className="tablewrap"><table className="num">
        <thead><tr><th>Agent</th><th className="r">New policies</th><th className="r">Upfront</th><th className="r">Premiums collected</th><th className="r">Ongoing</th><th className="r">Clawbacks</th><th className="r">Total</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.agentId}>
              <td>
                <b>{r.agentName}</b> <span className="mono muted">{r.agentCode}</span>
                {r.lines.length > 0 && (
                  <details style={{ marginTop: 4 }}>
                    <summary className="small muted" style={{ cursor: "pointer" }}>{r.lines.length} {r.lines.length === 1 ? "item" : "items"}</summary>
                    <table className="num" style={{ minWidth: 0, marginTop: 6, fontSize: 12.5 }}>
                      <tbody>
                        {r.lines.map((l, i) => (
                          <tr key={i}><td className="mono">{l.policyNumber}</td><td>{l.memberName}</td><td>{l.kind}</td><td className="r">{formatRand(l.amountCents)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                )}
              </td>
              <td className="r">{r.newPolicies}</td>
              <td className="r">{formatRand(r.upfrontCents)}</td>
              <td className="r">{formatRand(r.collectedCents)}</td>
              <td className="r">{formatRand(r.ongoingCents)}</td>
              <td className="r" style={r.clawbackCents ? { color: "var(--bad)" } : undefined}>{formatRand(r.clawbackCents)}</td>
              <td className="r"><b>{formatRand(r.totalCents)}</b></td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={7} className="muted">No agents yet. Add agents under Agents.</td></tr>}
        </tbody>
      </table></div>
      <p className="muted small">Imported members and their past payments don't earn commission, because they were sold before the platform. Premiums count in the month they're received.</p>
    </div>
  );
}
