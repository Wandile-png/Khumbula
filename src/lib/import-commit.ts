import { Prisma } from "@prisma/client";
import { db } from "./db";
import { encrypt, lookupHash } from "./crypto";
import { addDays } from "./dates";
import { computeStatus, waitingEnds } from "./rules";
import { premiumSchedule, type ImportData } from "./import";

export async function commitImportRow(opts: { tenantId: string; prefix: string; waitingMonths: number; graceDays: number; data: ImportData; today: Date; actor: string }) {
  const { data: d, today } = opts;
  const schedule = premiumSchedule(d, today, opts.graceDays);
  const everPaid = d.paidUpTo != null && d.paidUpTo >= d.startDate;
  const firstPaidAt = everPaid ? d.startDate : null;
  const waitingEndsAt = everPaid ? waitingEnds(d.startDate, opts.waitingMonths) : null;
  const status = computeStatus({ cancelled: false, firstPaidAt, waitingEndsAt, premiums: schedule, today });
  const lastMissed = [...schedule].reverse().find((p) => p.status === "MISSED");
  const idHash = lookupHash(d.idNumber);

  return db.$transaction(async (tx) => {
    let policyNumber = d.policyNumber;
    if (!policyNumber) {
      const t = await tx.tenant.update({ where: { id: opts.tenantId }, data: { policySeq: { increment: 1 } } });
      policyNumber = `${opts.prefix}-${t.policySeq}`;
    }
    const member = await tx.member.upsert({
      where: { tenantId_idHash: { tenantId: opts.tenantId, idHash } },
      update: { phone: d.phone, email: d.email, address: d.address },
      create: {
        tenantId: opts.tenantId, firstName: d.firstName, lastName: d.lastName, idNumberEnc: encrypt(d.idNumber), idHash,
        dateOfBirth: d.dateOfBirth, phone: d.phone, email: d.email, address: d.address,
      },
    });
    const yearsAgo = (age: number) => new Date(Date.UTC(today.getUTCFullYear() - age, 0, 1));
    const dependants: Prisma.DependantCreateWithoutPolicyInput[] = [
      ...(d.spouse ? [{ name: d.spouse.name, relation: "Spouse", kind: "SPOUSE", dateOfBirth: d.spouse.dateOfBirth, idNumberEnc: encrypt(d.spouse.idNumber) }] : []),
      ...d.children.map((c) => ({ name: c.name, relation: "Child", kind: "CHILD", dateOfBirth: yearsAgo(c.age) })),
      ...d.extended.map((e) => ({ name: e.name, relation: e.relation, kind: "EXTENDED", dateOfBirth: e.age != null ? yearsAgo(e.age) : null })),
    ];
    const policy = await tx.policy.create({
      data: {
        tenantId: opts.tenantId, memberId: member.id, planId: d.planId, policyNumber, premiumCents: d.premiumCents, status,
        debitDay: d.debitDay, paymentMethod: d.method, startDate: d.startDate, firstPaidAt, waitingEndsAt,
        consentAt: d.startDate, branch: d.branch, agentId: d.agentId, imported: true,
        lapsedAt: status === "LAPSED" && lastMissed ? addDays(lastMissed.dueDate, opts.graceDays) : null,
        dependants: { create: dependants },
        ...(d.beneficiary ? { beneficiary: { create: d.beneficiary } } : {}),
        premiums: {
          createMany: {
            data: schedule.map((p) => ({
              dueDate: p.dueDate, amountCents: d.premiumCents, status: p.status,
              ...(p.status === "PAID" ? { paidAt: p.dueDate, method: d.method, gatewayRef: "imported" } : {}),
            })),
          },
        },
      },
    });
    await tx.auditLog.create({ data: { tenantId: opts.tenantId, actor: opts.actor, action: "policy.imported", target: policy.id, detail: { policyNumber } } });
    return { policyNumber, status };
  });
}
