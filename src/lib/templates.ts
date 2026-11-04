/**
 * Starting templates for a new funeral home. A template sets the plans, premiums, cover tables, benefits and
 * branding; everything can be edited afterwards in Admin > Settings.
 */
import type { CoverRow, CoverTable } from "./rules";
import { DEFAULT_BENEFITS, DEFAULT_PLANS } from "./defaults";

type TierT = { minAge: number; maxAge: number; premiumCents: number; familyPremiumCents?: number | null };
export type PlanT = {
  code: string; name: string; description: string; coversSpouse: boolean; maxChildren: number; maxChildAge?: number; maxExtended: number;
  extendedAddOnCents?: number; extMinAge?: number; extMaxAge?: number; sortOrder: number; cover?: CoverTable; tiers: TierT[];
};
export type TenantT = {
  name: string; slug: string; tagline: string; policyPrefix: string; brandColor?: string; accentColor?: string;
  phone?: string; whatsapp?: string; email?: string; website?: string; address?: string; underwriter?: string; fspNumber?: string;
  licenceNote?: string; heroNote?: string; emergencyPhone?: string; logoUrl?: string; waitingMonths?: number; branches?: string[];
  groupSchemes?: { option: string; lives: string; coverCents: number; premiumCents?: number | null }[];
};
export type Template = { key: string; label: string; tenant: Partial<TenantT>; plans: PlanT[]; benefits: string[] };

const R = (rand: number) => Math.round(rand * 100);

/* ---------------- Tshipi-Noto, from the July 2026 brochure ---------------- */
const COLS = ["Accessories", "Catering", "Grave fee", "Tshidisehang", "Programmes"];
const row = (who: CoverRow["who"], label: string, fund: number, pre: number, cells: string[], ages?: [number, number]): CoverRow => ({
  who, label, fundCents: R(fund), preCents: R(pre), cells, ...(ages ? { minAge: ages[0], maxAge: ages[1] } : {}),
});
const kids = (c1421: [number, number, string[]], c613: [number, number, string[]], c05: [number, number, string[]]): CoverRow[] => [
  row("CHILD", "Child 14–21", c1421[0], c1421[1], c1421[2], [14, 21]),
  row("CHILD", "Child 6–13", c613[0], c613[1], c613[2], [6, 13]),
  row("CHILD", "Child 0–5", c05[0], c05[1], c05[2], [0, 5]),
];
const bands = (xs: [number, number, number, number][]): TierT[] => xs.map(([a, b, ind, fam]) => ({ minAge: a, maxAge: b, premiumCents: R(ind), familyPremiumCents: R(fam) }));

const TSHIPI_PLANS: PlanT[] = [
  {
    code: "executive", name: "Executive Plan", sortOrder: 1, coversSpouse: true, maxChildren: 6, maxChildAge: 21, maxExtended: 4,
    extendedAddOnCents: R(200), extMinAge: 18, extMaxAge: 65,
    description: "Cover for you, your spouse, children up to 21 and up to 4 extended family members.",
    tiers: bands([[18, 50, 180, 230], [51, 60, 220, 245], [61, 65, 235, 280]]),
    cover: { columns: COLS, rows: [
      row("MAIN", "Policy holder", 14000, 4000, ["Y", "Y", "Y", "Y", "N"]),
      row("SPOUSE", "Spouse", 14000, 4000, ["Y", "Y", "Y", "Y", "N"]),
      ...kids([10000, 2000, ["Y", "Y", "Y", "Y", "N"]], [7500, 1000, ["Y", "N", "Y", "N", "N"]], [3500, 500, ["N", "N", "Y", "N", "N"]]),
      row("EXTENDED", "Extended family", 10000, 2000, ["Y", "Y", "Y", "Y", "N"]),
    ] },
  },
  {
    code: "classic", name: "Classic Plan", sortOrder: 2, coversSpouse: true, maxChildren: 6, maxChildAge: 21, maxExtended: 4,
    extendedAddOnCents: R(250), extMinAge: 18, extMaxAge: 65,
    description: "Higher cover with funeral programmes, for your family and up to 4 extended family members.",
    tiers: bands([[18, 50, 220, 260], [51, 60, 240, 275], [61, 65, 270, 305]]),
    cover: { columns: COLS, rows: [
      row("MAIN", "Policy holder", 18000, 5000, ["Y", "Y", "Y", "Y", "100"]),
      row("SPOUSE", "Spouse", 18000, 5000, ["Y", "Y", "Y", "Y", "100"]),
      ...kids([14000, 2500, ["Y", "Y", "Y", "Y", "50"]], [7500, 1500, ["Y", "N", "Y", "N", "N"]], [3500, 500, ["N", "N", "Y", "N", "N"]]),
      row("EXTENDED", "Extended family", 14000, 2500, ["Y", "Y", "Y", "Y", "50"]),
    ] },
  },
  {
    code: "elegance", name: "Elegance Plan", sortOrder: 3, coversSpouse: true, maxChildren: 6, maxChildAge: 21, maxExtended: 0,
    description: "R30 000 cover for you and your spouse, with a R7 000 pre-funeral fund.",
    tiers: bands([[18, 50, 280, 310], [51, 60, 300, 330], [61, 65, 340, 360]]),
    cover: { columns: COLS, rows: [
      row("MAIN", "Policy holder", 30000, 7000, ["Y", "Y", "Y", "Y", "150"]),
      row("SPOUSE", "Spouse", 30000, 7000, ["Y", "Y", "Y", "Y", "150"]),
      ...kids([16000, 3000, ["Y", "Y", "Y", "Y", "100"]], [10000, 1500, ["Y", "N", "Y", "N", "N"]], [3500, 750, ["N", "N", "Y", "N", "N"]]),
    ] },
  },
  {
    code: "exclusive", name: "Exclusive Plan", sortOrder: 4, coversSpouse: true, maxChildren: 6, maxChildAge: 21, maxExtended: 0,
    description: "Our highest cover: R40 000 each for you and your spouse, plus a R5 000 tombstone.",
    tiers: bands([[18, 50, 310, 350], [51, 60, 360, 390], [61, 65, 410, 440]]),
    cover: { columns: [...COLS, "Tombstone"], rows: [
      row("MAIN", "Policy holder", 40000, 5000, ["Y", "Y", "Y", "Y", "200", "R5 000"]),
      row("SPOUSE", "Spouse", 40000, 5000, ["Y", "Y", "Y", "Y", "200", "R5 000"]),
      ...kids([18000, 3000, ["Y", "Y", "Y", "Y", "150", "N"]], [10000, 2500, ["Y", "N", "Y", "N", "N", "N"]], [3500, 750, ["N", "N", "Y", "N", "N", "N"]]),
    ] },
  },
  {
    code: "senior1", name: "Senior Citizen 1", sortOrder: 5, coversSpouse: true, maxChildren: 0, maxExtended: 0,
    description: "For main members aged 66 and over, with their spouse.",
    tiers: bands([[66, 74, 210, 240], [75, 120, 300, 360]]),
    cover: { columns: COLS, rows: [
      row("MAIN", "Policy holder", 11000, 0, ["Y", "N", "Y", "Y", "N"]),
      row("SPOUSE", "Spouse", 11000, 0, ["Y", "N", "Y", "Y", "N"]),
    ] },
  },
  {
    code: "senior2", name: "Senior Citizen 2", sortOrder: 6, coversSpouse: true, maxChildren: 0, maxExtended: 0,
    description: "Higher senior cover with catering, for members aged 66 and over.",
    tiers: bands([[66, 74, 360, 450], [75, 120, 420, 510]]),
    cover: { columns: COLS, rows: [
      row("MAIN", "Policy holder", 14000, 0, ["Y", "Y", "Y", "Y", "N"]),
      row("SPOUSE", "Spouse", 14000, 0, ["Y", "Y", "Y", "Y", "N"]),
    ] },
  },
  {
    code: "masakhane2", name: "Masakhane 2", sortOrder: 7, coversSpouse: false, maxChildren: 6, maxChildAge: 13, maxExtended: 8,
    description: "One price for the whole family, any age: you, extended family and children up to 13.",
    tiers: [{ minAge: 18, maxAge: 120, premiumCents: R(390) }],
    cover: { columns: COLS, rows: [
      row("MAIN", "Policy holder", 10000, 0, ["Y", "Y", "Y", "Y", "N"]),
      row("EXTENDED", "Extended family", 8000, 0, ["Y", "N", "Y", "Y", "N"]),
      row("CHILD", "Child 6–13", 5000, 0, ["Y", "N", "Y", "N", "N"], [6, 13]),
      row("CHILD", "Child 0–5", 2000, 0, ["N", "N", "Y", "N", "N"], [0, 5]),
    ] },
  },
];

export const TSHIPI_BRANCHES = [
  "Springs head office", "Springs parlour", "Alra Park", "Balfour", "Benoni", "Bethal", "Bronkhorstspruit", "Daveyton", "Delmas",
  "Devon", "Duduza", "Ekangala", "Embalenhle", "Etwatwa", "Geluksdal", "Groblersdal", "Heidelberg", "Katlehong",
  "Kwa-Mhlanga (Kameelpoortnek)", "Kwa-Mhlanga (Zakheni)", "Kwa-Thema (Marule Street)", "Kwa-Thema (Khaya Centre)",
  "Kwa-Thema (Civic Centre)", "Leondale", "Leslie", "Olievenhoutbosch", "Sebokeng", "Siyabuswa", "Soweto (Bara)",
  "Soweto (Jabulani)", "Standerton", "Tembisa", "Tsakane", "Villiers", "Vosloorus",
];

export const TEMPLATES: Record<string, Template> = {
  standard: {
    key: "standard",
    label: "Standard starter (3 plans)",
    tenant: {},
    plans: DEFAULT_PLANS.map((p) => ({ ...p, maxChildAge: 21 })),
    benefits: DEFAULT_BENEFITS,
  },
  "tshipi-noto": {
    key: "tshipi-noto",
    label: "Tshipi-Noto (7 plans from the 2026 brochure)",
    tenant: {
      name: "Tshipi-Noto Funeral Home",
      slug: "tshipi-noto",
      tagline: "Together we can make it",
      policyPrefix: "TN",
      brandColor: "#5A1C17",
      accentColor: "#DB8B6E",
      phone: "0861 TSHIPI (874 474)",
      email: "marketing@tshipinoto.co.za",
      website: "www.tshipinoto.co.za",
      address: "72 6th Street, Cnr 7th Avenue, Springs, 1560",
      emergencyPhone: "083 280 9246",
      underwriter: "Vodacom Life Assurance",
      fspNumber: "46591",
      licenceNote: "Tshipi-Noto Financial Services is an authorised financial services provider, FSP 46767",
      heroNote: "No joining fee · Grave fee up to R2 000 included after the 6-month waiting period",
      logoUrl: "/brands/tshipi-noto.png",
      waitingMonths: 6,
      branches: TSHIPI_BRANCHES,
      groupSchemes: [
        { option: "Option 1", lives: "Member + spouse", coverCents: R(15000), premiumCents: R(295) },
        { option: "", lives: "8 dependants", coverCents: R(11500) },
        { option: "Option 2", lives: "Member + spouse", coverCents: R(11500), premiumCents: R(395) },
        { option: "", lives: "13 dependants", coverCents: R(8000) },
      ],
    },
    plans: TSHIPI_PLANS,
    benefits: [
      "No joining fee",
      "Grave fee up to R2 000 included after the 6-month waiting period",
      "Pre-funeral fund paid within 2 working days of a valid claim",
      "Tshidisehang: a bucket of cakes, a R350 vegetable voucher and airtime up to R200",
      "Accessories: a tent, 6 tables, 60 chairs and an Easyloo toilet",
      "SMS \"FUNERAL\" to 071 892 5380 and we'll call you back",
      "35 branches",
      "Coffin or casket upgrades are at your own cost",
    ],
  },
};
