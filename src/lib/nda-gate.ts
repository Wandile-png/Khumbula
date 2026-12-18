import { cookies, headers } from "next/headers";
import { readLink } from "./auth";

export const ackCookie = (tenantId: string) => `kh_ack_${tenantId.slice(-10)}`;

/** Pages that never ask: the gate itself, staff/agent areas (they accept in admin), and payment return pages. */
export function exemptPath(slug: string, path: string) {
  const rest = path.slice(slug.length + 1).split("?")[0];
  return /^\/(acknowledge|admin|agent|pay)(\/|$)/.test(rest);
}

export async function hasAcknowledged(tenantId: string, version: string) {
  const tok = cookies().get(ackCookie(tenantId))?.value;
  const v = await readLink<{ tenantId: string; version: string }>(tok);
  return !!v && v.tenantId === tenantId && v.version === version;
}

export function requestedPath() {
  return headers().get("x-pathname") ?? "";
}
