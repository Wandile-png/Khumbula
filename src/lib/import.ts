/**
 * Bulk import of existing members from a CSV file (Excel: File > Save As > CSV).
 * parseCsv and checkRows are pure, so the preview and the import run exactly the same checks.
 */
import type { PaymentMethod, PremiumStatus } from "@prisma/client";
import { ageOn, parseSaId } from "./sa-id";
import { toE164 } from "./phone";
import { premiumFor } from "./rules";
import { toCents } from "./money";
import { addDays, addMonths, debitDateIn, utcDate } from "./dates";

export const IMPORT_MAX_ROWS = 1000;

export const COLUMNS: { key: string; required?: boolean; help: string; example: string }[] = [
  { key: "policy_number", help: "Your existing policy number. Leave blank to create a new one.", example: "EFH-0457" },
  { key: "first_name", required: true, help: "", example: "Nomvula" },
  { key: "last_name", required: true, help: "", example: "Dlamini" },
  { key: "id_number", required: true, help: "13-digit SA ID number", example: "8503125123089" },
  { key: "cellphone", required: true, help: "e.g. 0721234567", example: "0721234567" },
  { key: "email", help: "", example: "" },
  { key: "address", help: "", example: "12 Main Road, Benoni" },
  { key: "plan", required: true, help: "Plan name or code, as on your plans", example: "Immediate family" },
  { key: "start_date", required: true, help: "Date cover started (first premium), YYYY-MM-DD", example: "2024-03-01" },
  { key: "paid_up_to", help: "Last month fully paid, YYYY-MM. Blank if nothing paid yet.", example: "2026-11" },
  { key: "debit_day", help: "Day of the month the premium is due (1–31). Blank uses the start date's day.", example: "1" },
  { key: "payment_method", help: "debit order, card, eft or cash. Blank means cash.", example: "debit order" },
  { key: "premium", help: "Monthly premium in rand, if different from today's price", example: "" },
  { key: "branch", help: "Branch name, as in Settings", example: "" },
  { key: "agent_code", help: "Agent who sold it, e.g. AG101", example: "" },
  { key: "beneficiary_name", help: "", example: "Themba Dlamini" },
  { key: "beneficiary_relation", help: "", example: "Brother" },
  { key: "beneficiary_cellphone", help: "", example: "0829876543" },
  { key: "spouse_name", help: "", example: "Sipho Dlamini" },
  { key: "spouse_id", help: "Spouse's 13-digit SA ID number", example: "8201015009087" },
  { key: "children", help: "Name:Age separated by semicolons", example: "Ayanda Dlamini:9; Lwazi Dlamini:4" },
  { key: "extended", help: "Name:Relationship:Age separated by semicolons", example: "" },
];

export function templateCsv(planNames: string[]) {
  const head = COLUMNS.map((c) => c.key).join(",");
  const ex = COLUMNS.map((c) => (c.key === "plan" && planNames[0] ? planNames[0] : c.example)).map(csvCell).join(",");
  return head + "\r\n" + ex + "\r\n";
}

function csvCell(v: string) {
  return /[",;\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** RFC-4180 style parser. Detects comma or semicolon (some Excel setups in South Africa save with semicolons). */
export function parseCsv(text: string): { header: string[]; rows: { line: number; cells: string[] }[] } {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const out: string[][] = [];
  const lines: number[] = [];
  let row: string[] = [], cell = "", q = false, line = 1, rowLine = 1;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else { if (ch === "\n") line++; cell += ch; }
      continue;
    }
    if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); out.push(row); lines.push(rowLine);
      row = []; cell = ""; line++; rowLine = line;
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); out.push(row); lines.push(rowLine); }
  const header = (out[0] ?? []).map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const rows = out.slice(1).map((cells, i) => ({ line: lines[i + 1], cells })).filter((r) => r.cells.some((c) => c.trim() !== ""));
  return { header, rows };
}

export type PlanForImport = {
  id: string; code: string; name: string; coversSpouse: boolean; maxChildren: number; maxChildAge: number; maxExtended: number;
  extendedAddOnCents: number; extMinAge: number; extMaxAge: number;
  tiers: { minAge: number; maxAge: number; premiumCents: number; familyPremiumCents: number | null }[];
};

export type ImportCtx = {
  today: Date;
  plans: PlanForImport[];
  branches: string[];
  agents: Record<string, string>; // agent code (upper case) -> staff id
  existingPolicyNumbers: Set<string>;
  existingByIdNumber: Record<string, string>; // id number -> "EFH-1001 (Immediate family)" for members already on a policy
};

export type CheckedRow = {
  line: number;
  name: string;
  idMasked: string;
  planName: string;
  premiumCents: number | null;
  status: string;
  errors: string[];
  warnings: string[];
  data: ImportData | null;
};

export type ImportData = {
  policyNumber: string | null;
  firstName: string; lastName: string; idNumber: string; dateOfBirth: Date; phone: string; email: string; address: string;
  planId: string; premiumCents: number; startDate: Date; paidUpTo: Date | null; debitDay: number; method: PaymentMethod;
  branch: string; agentId: string | null;
  beneficiary: { name: string; relation: string; phone: string } | null;
  spouse: { name: string; idNumber: string; dateOfBirth: Date } | null;
  children: { name: string; age: number }[];
  extended: { name: string; relation: string; age: number | null }[];
};

const METHOD: Record<string, PaymentMethod> = {
  "debit order": "DEBICHECK", debitorder: "DEBICHECK", debit: "DEBICHECK", debicheck: "DEBICHECK", "debi check": "DEBICHECK", do: "DEBICHECK",
  card: "CARD", "credit card": "CARD", "debit card": "CARD",
  eft: "EFT", "instant eft": "EFT", "bank transfer": "EFT",
  cash: "CASH", "": "CASH",
};

/** Accepts 2024-03-01, 2024/03/01, 01/03/2024 and 1-3-2024 (day first, as used in South Africa). */
export function parseDate(v: string): Date | null {
  const s = v.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) return valid(+m[3], +m[2], +m[1]);
  return null;
}
function valid(y: number, mo: number, d: number) {
  const dt = utcDate(y, mo - 1, d);
  return dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt : null;
}
/** "2026-11", "11/2026" or a full date -> the last day of that month. */
export function parseMonthEnd(v: string): Date | null {
  const s = v.trim();
  let m = /^(\d{4})[-/.](\d{1,2})$/.exec(s);
  if (m) return +m[2] >= 1 && +m[2] <= 12 ? utcDate(+m[1], +m[2], 0) : null;
  m = /^(\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) return +m[1] >= 1 && +m[1] <= 12 ? utcDate(+m[2], +m[1], 0) : null;
  const d = parseDate(s);
  return d ? utcDate(d.getUTCFullYear(), d.getUTCMonth() + 1, 0) : null;
}

/** Excel drops the leading 0 from cellphone numbers saved as numbers. */
function fixPhone(v: string) {
  const d = v.replace(/[\s()-]/g, "");
  return /^[6-8]\d{8}$/.test(d) ? "0" + d : v;
}

function splitList(v: string) {
  return v.split(";").map((x) => x.trim()).filter(Boolean);
}

export function checkRows(header: string[], rows: { line: number; cells: string[] }[], ctx: ImportCtx): { missingColumns: string[]; rows: CheckedRow[] } {
  const missingColumns = COLUMNS.filter((c) => c.required && !header.includes(c.key)).map((c) => c.key);
  if (missingColumns.length) return { missingColumns, rows: [] };
  const col = (r: string[], k: string) => (r[header.indexOf(k)] ?? "").trim();
  const seenIds = new Map<string, number>();
  const seenPolicyNos = new Map<string, number>();
  const out: CheckedRow[] = [];

  for (const { line, cells } of rows) {
    const errors: string[] = [], warnings: string[] = [];
    const g = (k: string) => (header.includes(k) ? col(cells, k) : "");
    const first = g("first_name"), last = g("last_name");
    const idRaw = g("id_number");
    const idNumber = idRaw.replace(/\D/g, "");
    const row: CheckedRow = { line, name: `${first} ${last}`.trim() || "(no name)", idMasked: idNumber ? idNumber.slice(0, 6) + "•••••" + idNumber.slice(-2) : "", planName: g("plan"), premiumCents: null, status: "", errors, warnings, data: null };
    out.push(row);

    if (!first || !last) errors.push("First name and surname are required.");
    const id = parseSaId(idNumber, ctx.today);
    if (/e\+/i.test(idRaw)) errors.push("Excel has shortened the ID number. Format the id_number column as Text in Excel, retype it, and save again.");
    else if (!id.ok) errors.push(`ID number: ${id.error}`);
    else if (seenIds.has(idNumber)) errors.push(`Same ID number as line ${seenIds.get(idNumber)}.`);
    else if (ctx.existingByIdNumber[idNumber]) errors.push(`Already on the system: ${ctx.existingByIdNumber[idNumber]}.`);
    if (idNumber) seenIds.set(idNumber, seenIds.get(idNumber) ?? line);

    const phone = toE164(fixPhone(g("cellphone")));
    if (!phone) errors.push("Cellphone must be a 10-digit SA number, e.g. 0721234567.");

    const planKey = g("plan").toLowerCase();
    const plan = ctx.plans.find((p) => p.code.toLowerCase() === planKey || p.name.toLowerCase() === planKey);
    if (!plan) errors.push(planKey ? `Plan "${g("plan")}" not found. Use one of: ${ctx.plans.map((p) => p.name).join(", ")}.` : "Plan is required.");
    else row.planName = plan.name;

    const start = parseDate(g("start_date"));
    if (!start) errors.push("Start date must be a date like 2024-03-01.");
    else if (start.getTime() > ctx.today.getTime() + 62 * 86_400_000) errors.push("Start date is more than two months in the future.");

    const paidRaw = g("paid_up_to");
    const paidUpTo = paidRaw ? parseMonthEnd(paidRaw) : null;
    if (paidRaw && !paidUpTo) errors.push("Paid up to must be a month like 2026-11.");
    if (paidUpTo && start && paidUpTo < utcDate(start.getUTCFullYear(), start.getUTCMonth(), 1)) errors.push("Paid up to is before the start date.");
    if (paidUpTo && paidUpTo.getTime() > ctx.today.getTime() + 400 * 86_400_000) warnings.push("Paid up to is more than a year ahead.");

    const dayRaw = g("debit_day");
    const debitDay = dayRaw ? Number(dayRaw) : start ? start.getUTCDate() : 1;
    if (!Number.isInteger(debitDay) || debitDay < 1 || debitDay > 31) errors.push("Debit day must be a number from 1 to 31.");

    const methodRaw = g("payment_method").toLowerCase();
    const method = METHOD[methodRaw];
    if (!method) errors.push(`Payment method "${g("payment_method")}" not recognised. Use debit order, card, eft or cash.`);

    // family
    let spouse: ImportData["spouse"] = null;
    if (g("spouse_name")) {
      const s = parseSaId(g("spouse_id").replace(/\D/g, ""), ctx.today);
      if (plan && !plan.coversSpouse) errors.push(`${plan.name} doesn't cover a spouse.`);
      else if (!s.ok) errors.push(`Spouse ID: ${s.error}`);
      else spouse = { name: g("spouse_name"), idNumber: g("spouse_id").replace(/\D/g, ""), dateOfBirth: s.dateOfBirth };
    }
    const children: ImportData["children"] = [];
    for (const c of splitList(g("children"))) {
      const [name, age] = c.split(":").map((x) => x.trim());
      if (!name || age === undefined || !/^\d{1,2}$/.test(age)) { errors.push(`Child "${c}" should be written as Name:Age.`); continue; }
      children.push({ name, age: Number(age) });
    }
    const extended: ImportData["extended"] = [];
    for (const c of splitList(g("extended"))) {
      const [name, relation, age] = c.split(":").map((x) => x.trim());
      if (!name || !relation) { errors.push(`Extended member "${c}" should be written as Name:Relationship:Age.`); continue; }
      if (age && !/^\d{1,3}$/.test(age)) { errors.push(`Extended member "${c}": age must be a number.`); continue; }
      extended.push({ name, relation, age: age ? Number(age) : null });
    }
    if (plan) {
      if (children.length > plan.maxChildren) errors.push(`${plan.name} covers up to ${plan.maxChildren} children.`);
      if (children.some((c) => c.age > plan.maxChildAge)) warnings.push(`A child is older than ${plan.maxChildAge}, the plan's limit for children.`);
      if (extended.length > plan.maxExtended) errors.push(`${plan.name} covers up to ${plan.maxExtended} extended family members.`);
    }

    // premium
    let premium: number | null = null;
    const premRaw = g("premium").replace(/[R\s]/gi, "").replace(",", ".");
    if (premRaw) {
      const n = Number(premRaw);
      if (!Number.isFinite(n) || n <= 0 || n > 100000) errors.push(`Premium "${g("premium")}" isn't a valid amount.`);
      else premium = toCents(n);
    }
    if (plan && id.ok) {
      const age = ageOn(id.dateOfBirth, ctx.today);
      const priced = premiumFor(plan, age, { family: !!spouse || children.length > 0, extendedCount: extended.length });
      if (premium == null) {
        if (priced == null) errors.push(`Age ${age} is outside ${plan.name}'s current entry ages. Put the member's current premium in the premium column.`);
        else premium = priced;
      } else if (priced != null && priced !== premium) warnings.push(`Premium differs from today's price (R${(priced / 100).toFixed(2)}). The file's premium is used.`);
      else if (priced == null) warnings.push(`Age ${age} is outside ${plan.name}'s current entry ages. The file's premium is used.`);
    }
    row.premiumCents = premium;

    // branch and agent
    let branch = g("branch");
    if (branch && ctx.branches.length) {
      const match = ctx.branches.find((b) => b.toLowerCase() === branch.toLowerCase());
      if (match) branch = match;
      else { warnings.push(`Branch "${branch}" isn't in your branch list, so it was left blank.`); branch = ""; }
    }
    const agentCode = g("agent_code").toUpperCase();
    const agentId = agentCode ? ctx.agents[agentCode] ?? null : null;
    if (agentCode && !agentId) warnings.push(`Agent ${agentCode} not found, so the policy has no agent.`);

    // policy number
    const pn = g("policy_number");
    if (pn) {
      if (!/^[\w\-/]{2,30}$/.test(pn)) errors.push("Policy number can only use letters, numbers, - and /.");
      else if (ctx.existingPolicyNumbers.has(pn)) errors.push(`Policy number ${pn} already exists.`);
      else if (seenPolicyNos.has(pn)) errors.push(`Same policy number as line ${seenPolicyNos.get(pn)}.`);
      seenPolicyNos.set(pn, seenPolicyNos.get(pn) ?? line);
    }

    const benName = g("beneficiary_name");
    const benPhone = g("beneficiary_cellphone") ? toE164(fixPhone(g("beneficiary_cellphone"))) : null;
    if (g("beneficiary_cellphone") && !benPhone) warnings.push("Beneficiary cellphone isn't a valid SA number, so it was left out.");
    if (!benName) warnings.push("No beneficiary. Add one later on the policy.");

    if (!errors.length && id.ok && plan && start && phone && method && premium != null) {
      row.data = {
        policyNumber: pn || null,
        firstName: first, lastName: last, idNumber, dateOfBirth: id.dateOfBirth, phone, email: g("email"), address: g("address"),
        planId: plan.id, premiumCents: premium, startDate: start, paidUpTo, debitDay, method, branch, agentId,
        beneficiary: benName ? { name: benName, relation: g("beneficiary_relation"), phone: benPhone ?? "" } : null,
        spouse, children, extended,
      };
    }
  }
  return { missingColumns, rows: out };
}

/** Premium history kept for imported policies: enough for arrears and lapse status, without loading years of old rows. */
const HISTORY_MONTHS = 12;

export type PremiumPlan = { dueDate: Date; status: PremiumStatus };

/** Monthly premiums from the start date to today: paid up to the paid-up month, then missed once past the grace days. */
export function premiumSchedule(d: Pick<ImportData, "startDate" | "debitDay" | "paidUpTo">, today: Date, graceDays: number): PremiumPlan[] {
  const out: PremiumPlan[] = [];
  const from = addMonths(today, -HISTORY_MONTHS);
  let due = debitDateIn(d.startDate.getUTCFullYear(), d.startDate.getUTCMonth(), d.debitDay);
  if (due < d.startDate) due = debitDateIn(d.startDate.getUTCFullYear(), d.startDate.getUTCMonth() + 1, d.debitDay);
  for (let i = 0; due <= today && i < 600; i++) {
    if (due >= from) {
      const paid = d.paidUpTo != null && due <= d.paidUpTo;
      out.push({ dueDate: due, status: paid ? "PAID" : due < addDays(today, -graceDays) ? "MISSED" : "DUE" });
    }
    due = debitDateIn(due.getUTCFullYear(), due.getUTCMonth() + 1, d.debitDay);
  }
  // nothing due yet (a future start date): create the first premium so it shows as upcoming
  if (!out.length && due > today && (d.paidUpTo == null || due > d.paidUpTo)) out.push({ dueDate: due, status: "DUE" });
  return out;
}

