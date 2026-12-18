"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getTenant } from "@/lib/tenant";
import { signLink } from "@/lib/auth";
import { encrypt, lookupHash } from "@/lib/crypto";
import { parseSaId, normaliseId } from "@/lib/sa-id";
import { rateLimit } from "@/lib/ratelimit";
import { ackCookie } from "@/lib/nda-gate";
import { CONFIDENTIALITY_VERSION } from "@/lib/confidentiality";

const DAYS = 90;

export async function acknowledge(slug: string, form: FormData) {
  const t = await getTenant(slug);
  const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  const id = normaliseId(String(form.get("idNumber") ?? ""));
  const nextRaw = String(form.get("next") ?? "");
  const next = nextRaw.startsWith(`/${slug}`) && !nextRaw.startsWith("//") ? nextRaw : `/${slug}`;
  const back = (e: string) => `/${slug}/acknowledge?e=${e}&next=${encodeURIComponent(next)}&name=${encodeURIComponent(name)}`;

  const ip = headers().get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (!rateLimit(`ack:${ip}`, 20, 60 * 60_000)) redirect(back("rate"));
  if (name.split(" ").length < 2) redirect(back("name"));
  if (!parseSaId(id).ok) redirect(back("id"));
  if (form.get("agree") !== "on") redirect(back("agree"));

  const ack = await db.ndaAcknowledgement.create({
    data: {
      tenantId: t.id, name, idNumberEnc: encrypt(id), idHash: lookupHash(id), version: CONFIDENTIALITY_VERSION,
      ip, userAgent: (headers().get("user-agent") ?? "").slice(0, 300),
    },
  });
  const token = await signLink({ tenantId: t.id, version: CONFIDENTIALITY_VERSION, ack: ack.id }, DAYS * 24 * 60);
  cookies().set(ackCookie(t.id), token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DAYS * 86400 });
  redirect(next);
}
