import { db } from "@/lib/db";
import { getStaff } from "@/lib/auth";
import { commissionCsv, monthRange } from "@/lib/commission";
import { currentMonth, loadCommission } from "@/lib/commission-data";
import { audit } from "@/lib/audit";

/** Commission for a month as CSV, for payroll. */
export async function GET(req: Request, { params }: { params: { tenant: string } }) {
  const tenant = await db.tenant.findUnique({ where: { slug: params.tenant } });
  if (!tenant) return new Response("Not found", { status: 404 });
  const staff = await getStaff(tenant.id);
  if (!staff || !["OWNER", "ADMIN"].includes(staff.role)) return new Response("Sign in as an owner or admin.", { status: 401 });
  const m = new URL(req.url).searchParams.get("month") ?? "";
  const month = monthRange(m) ? m : currentMonth();
  const data = await loadCommission(tenant.id, month);
  await audit(tenant.id, staff.email, "commission.exported", month);
  return new Response("\uFEFF" + commissionCsv(data.rows, month), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${tenant.slug}-commission-${month}.csv"`, "Cache-Control": "no-store" },
  });
}
