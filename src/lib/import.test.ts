import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRows, parseCsv, templateCsv, parseMonthEnd, parseDate, premiumSchedule, type ImportCtx } from "./import";
import { makeTestId } from "./sa-id";
import { utcDate } from "./dates";

process.env.DATA_KEY = Buffer.alloc(32, 5).toString("base64");

const plans = [
  { id: "p1", code: "single", name: "Single cover", coversSpouse: false, maxChildren: 0, maxChildAge: 21, maxExtended: 0, extendedAddOnCents: 0, extMinAge: 0, extMaxAge: 120,
    tiers: [{ minAge: 18, maxAge: 64, premiumCents: 12000, familyPremiumCents: null }, { minAge: 65, maxAge: 84, premiumCents: 15000, familyPremiumCents: null }] },
  { id: "p2", code: "family", name: "Immediate family", coversSpouse: true, maxChildren: 6, maxChildAge: 21, maxExtended: 0, extendedAddOnCents: 0, extMinAge: 0, extMaxAge: 120,
    tiers: [{ minAge: 18, maxAge: 64, premiumCents: 28000, familyPremiumCents: null }] },
];
const today = utcDate(2026, 11, 17);
const ctx = (over: Partial<ImportCtx> = {}): ImportCtx => ({ today, plans, branches: ["Benoni"], agents: { AG101: "agent-1" }, existingPolicyNumbers: new Set(["EFH-0001"]), existingByIdNumber: {}, ...over });

test("template round-trips through the parser", () => {
  const { header, rows } = parseCsv(templateCsv(["Single cover"]));
  assert.equal(header[0], "policy_number");
  assert.equal(rows.length, 1);
});

test("semicolon files, quoted cells and Excel quirks", () => {
  const id1 = makeTestId("850312", 123, true), id2 = makeTestId("700101", 77, false);
  const csv = [
    "First Name;Last Name;ID Number;Cellphone;Plan;Start Date;Paid up to;Payment method;Children;Spouse name;Spouse ID;Agent code;Branch",
    `Nomvula;"Dlamini, Jr";${id1};721234567;immediate family;01/03/2024;2026-11;Debit order;"Ayanda:9; Lwazi:4";Sipho;${id2};ag101;benoni`,
    `Bad;Row;8.50312E+12;0721234567;Gold plan;2024-02-30;;cheque;;;;;`,
    `Dup;Row;${id1};0721234567;single;2024-01-01;;cash;;;;;`,
    ``,
  ].join("\r\n");
  const { header, rows } = parseCsv(csv);
  assert.equal(rows.length, 3);
  const out = checkRows(header, rows, ctx());
  assert.deepEqual(out.missingColumns, []);
  const [a, b, c] = out.rows;
  assert.ok(a.data, a.errors.join(" | "));
  assert.equal(a.data!.lastName, "Dlamini, Jr");
  assert.equal(a.data!.phone, "+27721234567");
  assert.equal(a.data!.method, "DEBICHECK");
  assert.equal(a.data!.children.length, 2);
  assert.equal(a.data!.agentId, "agent-1");
  assert.equal(a.data!.branch, "Benoni");
  assert.equal(a.premiumCents, 28000);
  assert.ok(!b.data);
  assert.ok(b.errors.some((e) => e.includes("Excel has shortened")));
  assert.ok(b.errors.some((e) => e.includes("not found")));
  assert.ok(b.errors.some((e) => e.includes("Start date")));
  assert.ok(b.errors.some((e) => e.includes("cheque")));
  assert.ok(c.errors.some((e) => e.includes("Same ID number as line 2")));
});

test("older members outside entry ages need their premium", () => {
  const old = makeTestId("400101", 5, false);
  const csv = `first_name,last_name,id_number,cellphone,plan,start_date,premium\nJoe,Old,${old},0821112222,single,2010-05-01,\nAnn,Old,${makeTestId("410101", 6, true)},0821112223,single,2010-05-01,R95.00`;
  const { header, rows } = parseCsv(csv);
  const out = checkRows(header, rows, ctx());
  assert.ok(out.rows[0].errors.some((e) => e.includes("outside")));
  assert.equal(out.rows[1].data?.premiumCents, 9500);
  assert.ok(out.rows[1].warnings.some((w) => w.includes("outside")));
});

test("missing required columns and existing members", () => {
  const id = makeTestId("900101", 9, true);
  assert.deepEqual(checkRows(["first_name"], [], ctx()).missingColumns.includes("id_number"), true);
  const csv = `policy_number,first_name,last_name,id_number,cellphone,plan,start_date\nEFH-0001,A,B,${id},0821112222,single,2025-01-01`;
  const { header, rows } = parseCsv(csv);
  const out = checkRows(header, rows, ctx({ existingByIdNumber: { [id]: "EFH-1004 (Single cover)" } }));
  assert.ok(out.rows[0].errors.some((e) => e.includes("Already on the system")));
  assert.ok(out.rows[0].errors.some((e) => e.includes("EFH-0001 already exists")));
});

test("dates and payment history", () => {
  assert.equal(parseMonthEnd("2026-02")!.toISOString().slice(0, 10), "2026-02-28");
  assert.equal(parseMonthEnd("11/2026")!.toISOString().slice(0, 10), "2026-11-30");
  assert.equal(parseDate("31/12/2025")!.toISOString().slice(0, 10), "2025-12-31");
  // paid to October, due on the 1st: Nov and Dec 2026 unpaid -> Nov missed, Dec missed (past grace) -> 2 missed
  const s = premiumSchedule({ startDate: utcDate(2026, 0, 1), debitDay: 1, paidUpTo: utcDate(2026, 10, 0) }, today, 7);
  assert.equal(s.length, 12);
  assert.equal(s.filter((x) => x.status === "PAID").length, 10);
  assert.deepEqual(s.slice(-2).map((x) => x.status), ["MISSED", "MISSED"]);
  // fully paid, 3 years: only last 12 months kept, all paid
  const s2 = premiumSchedule({ startDate: utcDate(2023, 5, 15), debitDay: 15, paidUpTo: utcDate(2026, 12, 0) }, today, 7);
  assert.ok(s2.length <= 13 && s2.every((x) => x.status === "PAID"));
  // due on the 15th of this month, unpaid, inside grace -> DUE
  const s3 = premiumSchedule({ startDate: utcDate(2026, 10, 15), debitDay: 15, paidUpTo: utcDate(2026, 11, 0) }, today, 7);
  assert.deepEqual(s3.map((x) => x.status), ["PAID", "DUE"]);
});
