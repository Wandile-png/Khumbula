import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCommission, monthRange, commissionCsv } from "./commission";

const D = (s: string) => new Date(s + "T00:00:00Z");
const rules = { upfrontBps: 20000, monthlyBps: 1000, clawbackMonths: 6 }; // 2x premium upfront, 10% ongoing
const { from, to } = monthRange("2026-12")!;

test("upfront, ongoing, clawback and imported policies", () => {
  const policies = [
    { id: "a", policyNumber: "EFH-1", memberName: "New Sale", agentId: "ag1", premiumCents: 28000, startDate: D("2026-12-01"), firstPaidAt: D("2026-12-01"), lapsedAt: null, imported: false },
    { id: "b", policyNumber: "EFH-2", memberName: "Old Client", agentId: "ag1", premiumCents: 12000, startDate: D("2025-01-01"), firstPaidAt: D("2025-01-01"), lapsedAt: null, imported: false },
    { id: "c", policyNumber: "EFH-3", memberName: "Early Lapse", agentId: "ag1", premiumCents: 15000, startDate: D("2026-08-01"), firstPaidAt: D("2026-08-01"), lapsedAt: D("2026-12-08"), imported: false },
    { id: "d", policyNumber: "EFH-4", memberName: "Late Lapse", agentId: "ag2", premiumCents: 15000, startDate: D("2025-08-01"), firstPaidAt: D("2025-08-01"), lapsedAt: D("2026-12-08"), imported: false },
    { id: "e", policyNumber: "EFH-5", memberName: "Imported", agentId: "ag2", premiumCents: 44000, startDate: D("2026-12-01"), firstPaidAt: D("2026-12-01"), lapsedAt: null, imported: true },
  ];
  const premiums = [
    { policyId: "a", amountCents: 28000, paidAt: D("2026-12-01"), gatewayRef: "pf1" },
    { policyId: "b", amountCents: 12000, paidAt: D("2026-12-02"), gatewayRef: "pf2" },
    { policyId: "b", amountCents: 12000, paidAt: D("2026-11-02"), gatewayRef: "pf3" }, // last month: ignored
    { policyId: "e", amountCents: 44000, paidAt: D("2026-12-01"), gatewayRef: "imported" }, // imported history: ignored
  ];
  const out = computeCommission(rules, from, to, policies, premiums);
  const ag1 = out.find((a) => a.agentId === "ag1")!;
  assert.equal(ag1.newPolicies, 1);
  assert.equal(ag1.upfrontCents, 56000); // 2 x R280
  assert.equal(ag1.ongoingCents, 2800 + 1200); // 10% of R280 + R120
  assert.equal(ag1.clawbackCents, -30000); // 2 x R150, lapsed within 6 months
  assert.equal(ag1.totalCents, 56000 + 4000 - 30000);
  assert.equal(out.find((a) => a.agentId === "ag2"), undefined); // late lapse: no clawback; imported: nothing
  const csv = commissionCsv(out.map((a) => ({ ...a, agentCode: "AG101", agentName: "Lindiwe" })), "2026-12");
  assert.ok(csv.includes("Clawback") && csv.includes("300.00"));
});

test("month ranges", () => {
  assert.equal(monthRange("2026-02")!.to.toISOString().slice(0, 10), "2026-03-01");
  assert.equal(monthRange("2026-13"), null);
});
