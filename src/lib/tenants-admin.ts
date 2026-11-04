import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { TEMPLATES } from "./templates";

export async function createTenantWithOwner(input: {
  slug: string; name: string; tagline: string; policyPrefix: string; brandColor?: string; accentColor?: string;
  template?: string; isDemo?: boolean;
  owner: { name: string; email: string; password: string };
}) {
  const tpl = TEMPLATES[input.template ?? "standard"] ?? TEMPLATES.standard;
  const { groupSchemes, branches, slug: _s, name: _n, ...brand } = tpl.tenant;
  return db.tenant.create({
    data: {
      ...brand,
      slug: input.slug,
      name: input.name,
      tagline: input.tagline || tpl.tenant.tagline || "",
      policyPrefix: input.policyPrefix,
      ...(input.brandColor ? { brandColor: input.brandColor } : {}),
      ...(input.accentColor ? { accentColor: input.accentColor } : {}),
      branches: branches ?? [],
      groupSchemes: groupSchemes ? (groupSchemes as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
      isDemo: !!input.isDemo,
      plans: {
        create: tpl.plans.map(({ tiers, cover, ...p }) => ({
          ...p,
          cover: cover ? (cover as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
          tiers: { create: tiers.map((t) => ({ minAge: t.minAge, maxAge: t.maxAge, premiumCents: t.premiumCents, familyPremiumCents: t.familyPremiumCents ?? null })) },
        })),
      },
      benefits: { create: tpl.benefits.map((label, i) => ({ label, sortOrder: i })) },
      staff: { create: { name: input.owner.name, email: input.owner.email.toLowerCase(), passwordHash: await bcrypt.hash(input.owner.password, 12), role: "OWNER" } },
    },
  });
}
