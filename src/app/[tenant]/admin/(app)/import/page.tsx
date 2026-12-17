import { getTenant } from "@/lib/tenant";
import { requireStaff } from "@/lib/auth";
import { ImportTool } from "@/components/ImportTool";

export default async function ImportPage({ params }: { params: { tenant: string } }) {
  const t = await getTenant(params.tenant);
  await requireStaff(t.id, t.slug, ["OWNER", "ADMIN"]);
  return (
    <div className="narrow stack" style={{ maxWidth: 900 }}>
      <div className="stack-s" style={{ gap: 2 }}><span className="eyebrow">Policies</span><h1>Import existing members</h1></div>
      <p className="muted">Bring members from your current system or spreadsheet onto the platform, up to 1 000 at a time.</p>
      <ImportTool slug={t.slug} />
    </div>
  );
}
