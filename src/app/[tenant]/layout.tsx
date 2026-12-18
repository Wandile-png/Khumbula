import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant";
import { exemptPath, hasAcknowledged, requestedPath } from "@/lib/nda-gate";
import { CONFIDENTIALITY_VERSION } from "@/lib/confidentiality";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { tenant: string } }): Promise<Metadata> {
  const t = await getTenant(params.tenant);
  return { title: t.name, description: t.tagline, ...(t.isDemo ? { robots: { index: false, follow: false } } : {}), ...(t.logoUrl ? { icons: { icon: t.logoUrl } } : {}) };
}

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: { tenant: string } }) {
  const t = await getTenant(params.tenant);
  if (t.requireNda) {
    const path = requestedPath();
    if (path && !exemptPath(t.slug, path) && !(await hasAcknowledged(t.id, CONFIDENTIALITY_VERSION))) {
      redirect(`/${t.slug}/acknowledge?next=${encodeURIComponent(path)}`);
    }
  }
  const style = { "--brand": t.brandColor, "--accent": t.accentColor } as React.CSSProperties;
  return (
    <div style={style}>
      {t.isDemo && (
        <div className="demo-banner wrap">
          Confidential demonstration for {t.name} by The Footprint Dev Tech · sample data, not a live policy system · by using it you agree to the{" "}
          <a href="/confidentiality" style={{ color: "inherit", textDecoration: "underline" }}>Confidentiality Terms</a>
        </div>
      )}
      {children}
    </div>
  );
}
