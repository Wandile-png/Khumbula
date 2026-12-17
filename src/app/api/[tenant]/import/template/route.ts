import { db } from "@/lib/db";
import { getStaff } from "@/lib/auth";
import { templateCsv } from "@/lib/import";

export async function GET(_req: Request, { params }: { params: { tenant: string } }) {
  const tenant = await db.tenant.findUnique({ where: { slug: params.tenant }, include: { plans: { where: { active: true }, orderBy: { sortOrder: "asc" } } } });
  if (!tenant) return new Response("Not found", { status: 404 });
  const staff = await getStaff(tenant.id);
  if (!staff || !["OWNER", "ADMIN"].includes(staff.role)) return new Response("Sign in as an owner or admin.", { status: 401 });
  return new Response("\uFEFF" + templateCsv(tenant.plans.map((p) => p.name)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${tenant.slug}-member-import-template.csv"`, "Cache-Control": "no-store" },
  });
}
