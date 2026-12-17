/**
 * Agent commission for one month. Pure: the page loads the rows, this works out the amounts.
 *
 * Three parts, each set per funeral home in Settings:
 *  - New policy (upfront): once, in the month a new policy's first premium is paid, a multiple of its monthly premium.
 *  - Ongoing: a percentage of every premium collected that month on the agent's policies.
 *  - Clawback: if a policy lapses within N months of starting, its upfront commission is taken back in the month it lapses.
 * Imported policies and their imported payment history earn nothing: they were sold and paid before the platform.
 */
export type CommissionRules = { upfrontBps: number; monthlyBps: number; clawbackMonths: number };

export type CommissionPolicy = {
  id: string; policyNumber: string; memberName: string; agentId: string; premiumCents: number;
  startDate: Date; firstPaidAt: Date | null; lapsedAt: Date | null; imported: boolean;
};
export type CommissionPremium = { policyId: string; amountCents: number; paidAt: Date | null; gatewayRef: string | null };

export type CommissionLine = { policyNumber: string; memberName: string; kind: "New policy" | "Premium collected" | "Clawback"; basisCents: number; amountCents: number };
export type AgentCommission = { agentId: string; newPolicies: number; collectedCents: number; upfrontCents: number; ongoingCents: number; clawbackCents: number; totalCents: number; lines: CommissionLine[] };

const pct = (cents: number, bps: number) => Math.round((cents * bps) / 10000);
const inMonth = (d: Date | null, from: Date, to: Date) => !!d && d >= from && d < to;

export function monthRange(ym: string): { from: Date; to: Date } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m || +m[2] < 1 || +m[2] > 12) return null;
  return { from: new Date(Date.UTC(+m[1], +m[2] - 1, 1)), to: new Date(Date.UTC(+m[1], +m[2], 1)) };
}

function addMonthsUtc(d: Date, n: number) {
  const x = new Date(d.getTime());
  x.setUTCMonth(x.getUTCMonth() + n);
  return x;
}

export function computeCommission(rules: CommissionRules, from: Date, to: Date, policies: CommissionPolicy[], premiums: CommissionPremium[]): AgentCommission[] {
  const byAgent = new Map<string, AgentCommission>();
  const get = (id: string) => {
    let a = byAgent.get(id);
    if (!a) { a = { agentId: id, newPolicies: 0, collectedCents: 0, upfrontCents: 0, ongoingCents: 0, clawbackCents: 0, totalCents: 0, lines: [] }; byAgent.set(id, a); }
    return a;
  };
  const pol = new Map(policies.map((p) => [p.id, p]));

  for (const p of policies) {
    if (p.imported) continue;
    const upfront = pct(p.premiumCents, rules.upfrontBps);
    if (inMonth(p.firstPaidAt, from, to)) {
      const a = get(p.agentId);
      a.newPolicies++;
      if (upfront) { a.upfrontCents += upfront; a.lines.push({ policyNumber: p.policyNumber, memberName: p.memberName, kind: "New policy", basisCents: p.premiumCents, amountCents: upfront }); }
    }
    if (upfront && p.firstPaidAt && inMonth(p.lapsedAt, from, to) && p.lapsedAt! < addMonthsUtc(p.startDate, rules.clawbackMonths)) {
      const a = get(p.agentId);
      a.clawbackCents -= upfront;
      a.lines.push({ policyNumber: p.policyNumber, memberName: p.memberName, kind: "Clawback", basisCents: p.premiumCents, amountCents: -upfront });
    }
  }
  for (const pr of premiums) {
    const p = pol.get(pr.policyId);
    if (!p || !inMonth(pr.paidAt, from, to)) continue;
    if (pr.gatewayRef === "imported") continue;
    const a = get(p.agentId);
    a.collectedCents += pr.amountCents;
    const amt = pct(pr.amountCents, rules.monthlyBps);
    if (amt) { a.ongoingCents += amt; a.lines.push({ policyNumber: p.policyNumber, memberName: p.memberName, kind: "Premium collected", basisCents: pr.amountCents, amountCents: amt }); }
  }
  for (const a of byAgent.values()) a.totalCents = a.upfrontCents + a.ongoingCents + a.clawbackCents;
  return Array.from(byAgent.values());
}

export function commissionCsv(rows: (AgentCommission & { agentCode: string; agentName: string })[], month: string) {
  const r = (c: number) => (c / 100).toFixed(2);
  const out = [["month", "agent_code", "agent_name", "policy_number", "member", "type", "premium", "commission"].join(",")];
  for (const a of rows) for (const l of a.lines) out.push([month, a.agentCode, `"${a.agentName}"`, l.policyNumber, `"${l.memberName}"`, l.kind, r(l.basisCents), r(l.amountCents)].join(","));
  out.push("");
  out.push(["month", "agent_code", "agent_name", "new_policies", "premiums_collected", "upfront", "ongoing", "clawbacks", "total"].join(","));
  for (const a of rows) out.push([month, a.agentCode, `"${a.agentName}"`, a.newPolicies, r(a.collectedCents), r(a.upfrontCents), r(a.ongoingCents), r(a.clawbackCents), r(a.totalCents)].join(","));
  return out.join("\r\n") + "\r\n";
}
