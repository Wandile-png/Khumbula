/**
 * Sample members, agents and claims for showing a funeral home the platform. Only used when "Add sample data"
 * is ticked at setup; the funeral home is then marked as a demonstration on every page.
 * Names and ID numbers are invented (ID numbers pass the checksum but belong to nobody on purpose).
 */
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { PaymentMethod, PremiumStatus } from "@prisma/client";
import { db } from "./db";
import { encrypt, lookupHash } from "./crypto";
import { makeTestId } from "./sa-id";
import { addDays, addMonths, debitDateIn, firstDebitAfter, todaySA } from "./dates";
import { computeStatus, premiumFor, waitingEnds } from "./rules";

type Dep = [name: string, kind: "SPOUSE" | "CHILD" | "EXTENDED", relation: string, age: number];
type Row = {
  first: string; last: string; dob: string; female: boolean; plan: string; method: PaymentMethod;
  monthsAgo: number; day: number; branch: string; agent: number | null; deps: Dep[]; missed: number[];
};

const AGENTS: [string, string][] = [
  ["Lindiwe Mokoena", "Kwa-Thema (Marule Street)"],
  ["Thabo Nkosi", "Springs parlour"],
  ["Zodwa Mahlangu", "Kwa-Mhlanga (Zakheni)"],
  ["Sibusiso Dube", "Tembisa"],
];

const ROWS: Row[] = [
  { first: "Nomsa", last: "Khumalo", dob: "870514", female: true, plan: "classic", method: "DEBICHECK", monthsAgo: 14, day: 25, branch: "Kwa-Thema (Marule Street)", agent: 0, deps: [["Bheki Khumalo", "SPOUSE", "Spouse", 40], ["Ayanda Khumalo", "CHILD", "Child", 12], ["Lwazi Khumalo", "CHILD", "Child", 4]], missed: [] },
  { first: "Petrus", last: "Mokoena", dob: "550902", female: false, plan: "senior1", method: "CASH", monthsAgo: 30, day: 1, branch: "Springs head office", agent: null, deps: [["Martha Mokoena", "SPOUSE", "Spouse", 68]], missed: [] },
  { first: "Thandiwe", last: "Ndlovu", dob: "950318", female: true, plan: "executive", method: "EFT", monthsAgo: 3, day: 15, branch: "Tembisa", agent: 3, deps: [], missed: [1] },
  { first: "Sello", last: "Mahlangu", dob: "800121", female: false, plan: "exclusive", method: "DEBICHECK", monthsAgo: 20, day: 26, branch: "Kwa-Mhlanga (Zakheni)", agent: 2, deps: [["Grace Mahlangu", "SPOUSE", "Spouse", 44], ["Neo Mahlangu", "CHILD", "Child", 16]], missed: [] },
  { first: "Busisiwe", last: "Dube", dob: "720611", female: true, plan: "masakhane2", method: "CASH", monthsAgo: 9, day: 1, branch: "Tsakane", agent: null, deps: [["Ruth Dube", "EXTENDED", "Mother", 74], ["Simon Dube", "EXTENDED", "Brother", 49], ["Karabo Dube", "CHILD", "Child", 8]], missed: [2, 1] },
  { first: "Mpho", last: "Sithole", dob: "910804", female: false, plan: "elegance", method: "CARD", monthsAgo: 5, day: 25, branch: "Soweto (Jabulani)", agent: 1, deps: [["Lerato Sithole", "SPOUSE", "Spouse", 33], ["Kgosi Sithole", "CHILD", "Child", 2]], missed: [] },
  { first: "Johannes", last: "Nkosi", dob: "580317", female: false, plan: "senior2", method: "DEBICHECK", monthsAgo: 11, day: 1, branch: "Heidelberg", agent: null, deps: [["Elizabeth Nkosi", "SPOUSE", "Spouse", 70]], missed: [1] },
  { first: "Zanele", last: "Radebe", dob: "890925", female: true, plan: "classic", method: "DEBICHECK", monthsAgo: 2, day: 26, branch: "Springs parlour", agent: 1, deps: [["Tumi Radebe", "CHILD", "Child", 15], ["Mavis Radebe", "EXTENDED", "Mother", 61]], missed: [] },
  { first: "Vusi", last: "Shabangu", dob: "930130", female: false, plan: "executive", method: "CARD", monthsAgo: 1, day: 15, branch: "Kwa-Thema (Marule Street)", agent: 0, deps: [], missed: [] },
  { first: "Precious", last: "Mthembu", dob: "760708", female: true, plan: "classic", method: "EFT", monthsAgo: 16, day: 20, branch: "Daveyton", agent: null, deps: [["Sipho Mthembu", "SPOUSE", "Spouse", 52], ["Ntando Mthembu", "CHILD", "Child", 19]], missed: [] },
  { first: "Kabelo", last: "Masilela", dob: "840412", female: false, plan: "elegance", method: "DEBICHECK", monthsAgo: 7, day: 25, branch: "Siyabuswa", agent: 2, deps: [["Dineo Masilela", "SPOUSE", "Spouse", 39]], missed: [] },
  { first: "Ntombi", last: "Zwane", dob: "980227", female: true, plan: "executive", method: "DEBICHECK", monthsAgo: 0, day: 26, branch: "Vosloorus", agent: 3, deps: [["Ayabonga Zwane", "CHILD", "Child", 3]], missed: [] },
  { first: "Lucky", last: "Maseko", dob: "670505", female: false, plan: "executive", method: "DEBICHECK", monthsAgo: 26, day: 1, branch: "Benoni", agent: null, deps: [["Thoko Maseko", "SPOUSE", "Spouse", 57]], missed: [] },
  { first: "Agnes", last: "Sibiya", dob: "490815", female: true, plan: "senior1", method: "CASH", monthsAgo: 40, day: 15, branch: "Katlehong", agent: 0, deps: [], missed: [] },
];

const yearsAgo = (today: Date, age: number) => new Date(Date.UTC(today.getUTCFullYear() - age, 5, 1));

export async function seedDemo(tenantId: string) {
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: tenantId }, include: { plans: { include: { tiers: true } } } });
  const today = todaySA();
  let policySeq = tenant.policySeq;
  let agentSeq = tenant.agentSeq;
  let claimSeq = tenant.claimSeq;

  // Agents get an unusable random password; the owner sets a real one under Admin > Agents to demo the agent view.
  const unusable = await bcrypt.hash(randomBytes(24).toString("hex"), 10);
  const agentIds: string[] = [];
  for (const [name] of AGENTS) {
    agentSeq++;
    const code = `AG${agentSeq}`;
    const a = await db.staffUser.create({
      data: { tenantId, name, email: `${code.toLowerCase()}@demo.invalid`, role: "AGENT", agentCode: code, passwordHash: unusable, phone: "" },
    });
    agentIds.push(a.id);
  }

  const created: Record<string, { policyId: string; memberDob: Date }> = {};
  for (const [i, r] of ROWS.entries()) {
    const plan = tenant.plans.find((p) => p.code === r.plan);
    if (!plan) continue;
    const idNumber = makeTestId(r.dob, 300 + i * 53, r.female);
    const yy = Number(r.dob.slice(0, 2));
    const dob = new Date(Date.UTC((yy > today.getUTCFullYear() % 100 ? 1900 : 2000) + yy, Number(r.dob.slice(2, 4)) - 1, Number(r.dob.slice(4, 6))));
    let age = today.getUTCFullYear() - dob.getUTCFullYear();
    if (today < new Date(Date.UTC(today.getUTCFullYear(), dob.getUTCMonth(), dob.getUTCDate()))) age--;

    const family = r.deps.some((d) => d[1] !== "EXTENDED");
    const extended = r.deps.filter((d) => d[1] === "EXTENDED").length;
    const premium = premiumFor(plan, age, { family, extendedCount: extended });
    if (premium == null) continue;

    const startMonth = addMonths(today, -r.monthsAgo);
    const start = r.monthsAgo === 0 ? firstDebitAfter(today, r.day) : debitDateIn(startMonth.getUTCFullYear(), startMonth.getUTCMonth(), r.day);

    const dues: Date[] = [];
    for (let d = start; d <= today; d = addMonths(d, 1)) dues.push(d);
    const premiums = dues.map((d, k) => {
      const fromEnd = dues.length - k;
      const missed = r.missed.includes(fromEnd);
      return { dueDate: d, amountCents: premium, status: (missed ? "MISSED" : "PAID") as PremiumStatus, paidAt: missed ? null : d, method: missed ? null : r.method, gatewayRef: missed ? null : `demo-${i}-${k}` };
    });
    if (!premiums.length) premiums.push({ dueDate: start, amountCents: premium, status: "DUE", paidAt: null, method: null, gatewayRef: null });

    const firstPaid = premiums.find((p) => p.status === "PAID");
    const firstPaidAt = firstPaid ? firstPaid.dueDate : null;
    const waitingEndsAt = firstPaidAt ? waitingEnds(start, tenant.waitingMonths) : null;
    const status = computeStatus({ cancelled: false, firstPaidAt, waitingEndsAt, premiums, today });

    const member = await db.member.create({
      data: {
        tenantId, firstName: r.first, lastName: r.last, idNumberEnc: encrypt(idNumber), idHash: lookupHash(idNumber), dateOfBirth: dob,
        phone: `+2772${String(1100000 + i * 7919).slice(-7)}`, address: `${r.branch}, Gauteng`,
        createdAt: addDays(start, -3),
      },
    });
    policySeq++;
    const policy = await db.policy.create({
      data: {
        tenantId, memberId: member.id, planId: plan.id, policyNumber: `${tenant.policyPrefix}-${policySeq}`, premiumCents: premium, status,
        debitDay: r.day, paymentMethod: r.method, startDate: start, firstPaidAt, waitingEndsAt, consentAt: addDays(start, -3),
        createdAt: addDays(start, -3), branch: tenant.branches.includes(r.branch) ? r.branch : "",
        agentId: r.agent != null ? agentIds[r.agent] : null,
        dependants: { create: r.deps.map(([name, kind, relation, a]) => ({ name, kind, relation, dateOfBirth: yearsAgo(today, a) })) },
        beneficiary: { create: { name: r.deps[0]?.[0] ?? `Thabo ${r.last}`, relation: r.deps[0]?.[2] ?? "Brother", phone: "+27820000000" } },
        premiums: { createMany: { data: premiums } },
        ...(r.method === "DEBICHECK" ? { mandate: { create: { bank: "Capitec", accountType: "Savings", accountLast4: String(4000 + i * 37).slice(-4), status: "APPROVED" } } } : {}),
      },
    });
    created[`${r.first} ${r.last}`] = { policyId: policy.id, memberDob: dob };
  }

  const claims: { policy: string; deceased: string; relation: string; daysAgo: number; cause: "NATURAL" | "ACCIDENTAL"; status: "LOGGED" | "DOCUMENTS"; docs: [boolean, boolean, boolean] }[] = [
    { policy: "Petrus Mokoena", deceased: "Martha Mokoena", relation: "Spouse", daysAgo: 3, cause: "NATURAL", status: "DOCUMENTS", docs: [true, false, true] },
    { policy: "Sello Mahlangu", deceased: "Neo Mahlangu", relation: "Child", daysAgo: 1, cause: "ACCIDENTAL", status: "LOGGED", docs: [false, false, false] },
  ];
  for (const c of claims) {
    const p = created[c.policy];
    if (!p) continue;
    claimSeq++;
    await db.claim.create({
      data: {
        tenantId, policyId: p.policyId, number: `CL-${claimSeq}`, deceased: c.deceased, relation: c.relation, dateOfDeath: addDays(today, -c.daysAgo),
        cause: c.cause, status: c.status, docDha1663: c.docs[0], docDeathCert: c.docs[1], docIds: c.docs[2], createdAt: addDays(today, -c.daysAgo + 1),
      },
    });
  }

  await db.tenant.update({ where: { id: tenantId }, data: { policySeq, agentSeq, claimSeq } });
}
