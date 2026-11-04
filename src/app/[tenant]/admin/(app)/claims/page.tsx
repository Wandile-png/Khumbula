import Link from "next/link";
import { db } from "@/lib/db";
import { getTenant } from "@/lib/tenant";
import { formatDate } from "@/lib/dates";
import { asCoverTable, claimScreen, coverFor, type CoverWho } from "@/lib/rules";
import { ageOn } from "@/lib/sa-id";
import { formatRand } from "@/lib/money";
import { addWorkingDays } from "@/lib/dates";
import { updateClaim } from "../../actions";

const NEXT: Record<string, [string, string][]> = {
  LOGGED: [["DOCUMENTS", "Request documents"], ["DECLINED", "Decline"]],
  DOCUMENTS: [["APPROVED", "Approve"], ["DECLINED", "Decline"]],
  APPROVED: [["PAID", "Mark paid"]],
};
const ERR: Record<string, string> = { flow: "That step isn't allowed from the claim's current status.", docs: "Tick all three documents before approving." };

export default async function Claims({ params, searchParams }: { params: { tenant: string }; searchParams: { ok?: string; e?: string } }) {
  const t = await getTenant(params.tenant);
  const claims = await db.claim.findMany({ where: { tenantId: t.id }, include: { policy: { include: { member: true, plan: true, dependants: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <div className="stack">
      <h1>Claims</h1>
      {searchParams.ok && <p className="flash">Claim {searchParams.ok} updated.</p>}
      {searchParams.e && <p className="flash bad">{ERR[searchParams.e]}</p>}
      {claims.map((c) => {
        const table = asCoverTable(c.policy.plan.cover);
        const dep = c.policy.dependants.find((d) => d.name === c.deceased);
        const who: CoverWho = dep ? ((["SPOUSE", "CHILD", "EXTENDED"].includes(dep.kind) ? dep.kind : "EXTENDED") as CoverWho) : "MAIN";
        const ageAtDeath = dep ? (dep.dateOfBirth ? ageOn(dep.dateOfBirth, c.dateOfDeath) : null) : ageOn(c.policy.member.dateOfBirth, c.dateOfDeath);
        const pay = table ? coverFor(table, who, ageAtDeath) : null;
        const screen = claimScreen({ status: c.policy.status, firstPaidAt: c.policy.firstPaidAt, waitingEndsAt: c.policy.waitingEndsAt, dateOfDeath: c.dateOfDeath, cause: c.cause });
        return (
          <form key={c.id} action={updateClaim.bind(null, t.slug)} className="panel stack">
            <input type="hidden" name="claimId" value={c.id} />
            <div className="row between">
              <div><b className="mono">{c.number}</b> · {c.deceased} <span className="muted">({c.relation})</span><div className="muted small">Died {formatDate(c.dateOfDeath)}, {c.cause.toLowerCase()} · policy <Link href={`/${t.slug}/admin/policies/${c.policyId}`} className="mono">{c.policy.policyNumber}</Link> · logged {formatDate(c.createdAt)}</div></div>
              <span className={`chip s-${c.status}`}>{c.status.toLowerCase()}</span>
            </div>
            {pay && (
              <p className="small num">
                Payable: <b>{formatRand(pay.fundCents, { whole: true })}</b> funeral fund
                {pay.preCents ? <> · <b>{formatRand(pay.preCents, { whole: true })}</b> pre-funeral fund, due within 2 working days, by {formatDate(addWorkingDays(c.createdAt, 2))}</> : null}
              </p>
            )}
            <p className="small" style={{ color: screen.covered ? "var(--ok)" : "var(--bad)", fontWeight: 600 }}>{screen.covered ? "Likely covered" : "Check cover"}: {screen.reason}</p>
            <div className="row small">
              <label className="row" style={{ gap: 6 }}><input type="checkbox" name="docDha1663" defaultChecked={c.docDha1663} /> DHA-1663 notification</label>
              <label className="row" style={{ gap: 6 }}><input type="checkbox" name="docDeathCert" defaultChecked={c.docDeathCert} /> Death certificate</label>
              <label className="row" style={{ gap: 6 }}><input type="checkbox" name="docIds" defaultChecked={c.docIds} /> Certified IDs</label>
            </div>
            <label className="f">Notes<textarea id={`notes-${c.id}`} name="notes" rows={2} defaultValue={c.notes} /></label>
            <div className="row">
              <button className="btn ghost sm" type="submit">Save</button>
              {(NEXT[c.status] ?? []).map(([to, label]) => <button key={to} className="btn sm" type="submit" name="to" value={to}>{label}</button>)}
            </div>
          </form>
        );
      })}
      {!claims.length && <p className="muted">No claims logged.</p>}
    </div>
  );
}
