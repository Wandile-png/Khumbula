import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getStaff } from "@/lib/auth";
import { lookupHash } from "@/lib/crypto";
import { todaySA } from "@/lib/dates";
import { checkRows, IMPORT_MAX_ROWS, parseCsv, type ImportCtx } from "@/lib/import";
import { commitImportRow } from "@/lib/import-commit";
import { audit } from "@/lib/audit";

export const maxDuration = 60;

const Body = z.object({
  csv: z.string().max(3_000_000),
  mode: z.enum(["check", "import"]),
  lines: z.array(z.number().int()).max(100).optional(),
});

/**
 * mode "check": validate every row and return the preview. Nothing is saved.
 * mode "import": re-check the given lines (at most 100 per call, so each call finishes quickly) and save the valid ones.
 */
export async function POST(req: Request, { params }: { params: { tenant: string } }) {
  const tenant = await db.tenant.findUnique({ where: { slug: params.tenant }, include: { plans: { where: { active: true }, include: { tiers: true } } } });
  if (!tenant) return NextResponse.json({ error: "Unknown funeral home." }, { status: 404 });
  const staff = await getStaff(tenant.id);
  if (!staff || !["OWNER", "ADMIN"].includes(staff.role)) return NextResponse.json({ error: "Only owners and admins can import members." }, { status: 403 });

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "The file couldn't be read. Save it from Excel as CSV and try again." }, { status: 400 });
  const { header, rows: all } = parseCsv(parsed.data.csv);
  if (all.length > IMPORT_MAX_ROWS) return NextResponse.json({ error: `The file has ${all.length} members. Split it into files of ${IMPORT_MAX_ROWS} or fewer.` }, { status: 400 });
  const rows = parsed.data.mode === "import" ? all.filter((r) => parsed.data.lines?.includes(r.line)) : all;

  // what's already on the system, for duplicate checks
  const idCol = header.indexOf("id_number");
  const pnCol = header.indexOf("policy_number");
  const ids = idCol < 0 ? [] : all.map((r) => (r.cells[idCol] ?? "").replace(/\D/g, "")).filter((x) => x.length === 13);
  const byHash = new Map(ids.map((id) => [lookupHash(id), id]));
  const existingMembers = byHash.size
    ? await db.member.findMany({
        where: { tenantId: tenant.id, idHash: { in: Array.from(byHash.keys()) } },
        select: { idHash: true, policies: { where: { cancelledAt: null }, select: { policyNumber: true, plan: { select: { name: true } } }, take: 1 } },
      })
    : [];
  const existingByIdNumber: Record<string, string> = {};
  for (const m of existingMembers) {
    const p = m.policies[0];
    if (p) existingByIdNumber[byHash.get(m.idHash)!] = `${p.policyNumber} (${p.plan.name})`;
  }
  const pns = pnCol < 0 ? [] : all.map((r) => (r.cells[pnCol] ?? "").trim()).filter(Boolean);
  const existingPolicyNumbers = new Set(
    pns.length ? (await db.policy.findMany({ where: { policyNumber: { in: pns } }, select: { policyNumber: true } })).map((p) => p.policyNumber) : [],
  );
  const agents = Object.fromEntries(
    (await db.staffUser.findMany({ where: { tenantId: tenant.id, role: "AGENT", active: true }, select: { id: true, agentCode: true } }))
      .filter((a) => a.agentCode)
      .map((a) => [a.agentCode!.toUpperCase(), a.id]),
  );
  const today = todaySA();
  const ctx: ImportCtx = { today, plans: tenant.plans, branches: tenant.branches, agents, existingPolicyNumbers, existingByIdNumber };
  const checked = checkRows(header, rows, ctx);
  if (checked.missingColumns.length) {
    return NextResponse.json({ error: `The file is missing these columns: ${checked.missingColumns.join(", ")}. Start from the template.` }, { status: 400 });
  }

  if (parsed.data.mode === "check") {
    return NextResponse.json({
      rows: checked.rows.map(({ data, ...r }) => ({ ...r, ok: !!data })),
      total: checked.rows.length,
      valid: checked.rows.filter((r) => r.data).length,
    });
  }

  const results: { line: number; ok: boolean; policyNumber?: string; error?: string }[] = [];
  for (const r of checked.rows) {
    if (!r.data) { results.push({ line: r.line, ok: false, error: r.errors[0] ?? "Not valid" }); continue; }
    try {
      const out = await commitImportRow({ tenantId: tenant.id, prefix: tenant.policyPrefix, waitingMonths: tenant.waitingMonths, graceDays: tenant.graceDays, data: r.data, today, actor: staff.email });
      results.push({ line: r.line, ok: true, policyNumber: out.policyNumber });
    } catch (e) {
      console.error("import row failed", r.line, e);
      results.push({ line: r.line, ok: false, error: "Couldn't be saved. It may already have been imported." });
    }
  }
  await audit(tenant.id, staff.email, "members.imported", "", { lines: rows.length, saved: results.filter((x) => x.ok).length });
  return NextResponse.json({ results });
}
