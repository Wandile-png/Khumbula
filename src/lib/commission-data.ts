import { db } from "./db";
import { computeCommission, monthRange, type AgentCommission } from "./commission";
import { todaySA } from "./dates";

export function currentMonth() {
  const t = todaySA();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The last 12 months, newest first, as "YYYY-MM". */
export function recentMonths(n = 12) {
  const t = todaySA();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export const monthLabel = (ym: string) => new Date(ym + "-01T00:00:00Z").toLocaleDateString("en-ZA", { month: "long", year: "numeric", timeZone: "UTC" });

export async function loadCommission(tenantId: string, ym: string, agentId?: string) {
  const range = monthRange(ym) ?? monthRange(currentMonth())!;
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { commissionUpfrontBps: true, commissionMonthlyBps: true, commissionClawbackMonths: true } });
  const rules = { upfrontBps: tenant.commissionUpfrontBps, monthlyBps: tenant.commissionMonthlyBps, clawbackMonths: tenant.commissionClawbackMonths };
  const agentFilter = agentId ? { agentId } : { agentId: { not: null } };
  const [policies, premiums, agents] = await Promise.all([
    db.policy.findMany({
      where: { tenantId, ...agentFilter, OR: [{ firstPaidAt: { gte: range.from, lt: range.to } }, { lapsedAt: { gte: range.from, lt: range.to } }, { premiums: { some: { paidAt: { gte: range.from, lt: range.to } } } }] },
      select: { id: true, policyNumber: true, agentId: true, premiumCents: true, startDate: true, firstPaidAt: true, lapsedAt: true, imported: true, member: { select: { firstName: true, lastName: true } } },
    }),
    db.premium.findMany({
      where: { status: "PAID", paidAt: { gte: range.from, lt: range.to }, policy: { tenantId, ...agentFilter } },
      select: { policyId: true, amountCents: true, paidAt: true, gatewayRef: true },
    }),
    db.staffUser.findMany({ where: { tenantId, role: "AGENT", ...(agentId ? { id: agentId } : {}) }, select: { id: true, name: true, agentCode: true, active: true } }),
  ]);
  const result = computeCommission(
    rules, range.from, range.to,
    policies.map((p) => ({ ...p, agentId: p.agentId!, memberName: `${p.member.firstName} ${p.member.lastName}` })),
    premiums,
  );
  const byId = new Map(result.map((r) => [r.agentId, r]));
  const empty = (id: string): AgentCommission => ({ agentId: id, newPolicies: 0, collectedCents: 0, upfrontCents: 0, ongoingCents: 0, clawbackCents: 0, totalCents: 0, lines: [] });
  const rows = agents
    .map((a) => ({ ...(byId.get(a.id) ?? empty(a.id)), agentName: a.name, agentCode: a.agentCode ?? "", active: a.active }))
    .filter((r) => r.active || r.lines.length)
    .sort((a, b) => b.totalCents - a.totalCents);
  return { rules, rows, month: ym, configured: rules.upfrontBps > 0 || rules.monthlyBps > 0 };
}
