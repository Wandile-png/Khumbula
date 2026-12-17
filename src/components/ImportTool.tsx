"use client";

import { useMemo, useState } from "react";

type Row = { line: number; name: string; idMasked: string; planName: string; premiumCents: number | null; status: string; errors: string[]; warnings: string[]; ok: boolean };
type Result = { line: number; ok: boolean; policyNumber?: string; error?: string };

const rand = (c: number | null) => (c == null ? "" : "R " + (c / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, " "));
const CHUNK = 50;

export function ImportTool({ slug }: { slug: string }) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<"all" | "errors" | "warnings" | "ok">("all");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);

  const counts = useMemo(() => {
    const r = rows ?? [];
    return { all: r.length, errors: r.filter((x) => !x.ok).length, warnings: r.filter((x) => x.ok && x.warnings.length).length, ok: r.filter((x) => x.ok).length };
  }, [rows]);
  const shown = (rows ?? []).filter((r) => filter === "all" || (filter === "errors" ? !r.ok : filter === "warnings" ? r.ok && r.warnings.length > 0 : r.ok));

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError(""); setRows(null); setResults(null); setProgress(null);
    if (!/\.csv$/i.test(f.name)) return setError("Choose a .csv file. In Excel: File > Save As > CSV (Comma delimited).");
    if (f.size > 3_000_000) return setError("That file is larger than 3 MB. Split it into smaller files.");
    const text = await f.text();
    setCsv(text); setFileName(f.name);
    await check(text);
  }

  async function check(text: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/${slug}/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv: text, mode: "check" }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "The file couldn't be checked.");
      setRows(json.rows);
      setFilter(json.valid < json.total ? "errors" : "all");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The file couldn't be checked.");
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    const lines = (rows ?? []).filter((r) => r.ok).map((r) => r.line);
    if (!lines.length) return;
    setBusy(true); setError("");
    const out: Result[] = [];
    setProgress({ done: 0, total: lines.length });
    try {
      for (let i = 0; i < lines.length; i += CHUNK) {
        const part = lines.slice(i, i + CHUNK);
        const res = await fetch(`/api/${slug}/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv, mode: "import", lines: part }) });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "The import stopped.");
        out.push(...json.results);
        setProgress({ done: Math.min(lines.length, i + part.length), total: lines.length });
      }
    } catch (e) {
      setError((e instanceof Error ? e.message : "The import stopped.") + " Members saved so far are kept. Check the file again to see what's left.");
    } finally {
      setResults(out);
      setBusy(false);
    }
  }

  if (results) {
    const saved = results.filter((r) => r.ok);
    const failed = results.filter((r) => !r.ok);
    return (
      <div className="stack">
        <p className="flash">{saved.length} {saved.length === 1 ? "member" : "members"} imported.{failed.length ? ` ${failed.length} couldn't be saved.` : ""}</p>
        {error && <p className="flash bad">{error}</p>}
        {failed.length > 0 && (
          <div className="tablewrap"><table><thead><tr><th>Line</th><th>Problem</th></tr></thead><tbody>
            {failed.map((f) => <tr key={f.line}><td className="num">{f.line}</td><td>{f.error}</td></tr>)}
          </tbody></table></div>
        )}
        <div className="row">
          <a className="btn" href={`/${slug}/admin/policies`}>View policies</a>
          <button type="button" className="btn ghost" onClick={() => { setResults(null); setRows(null); setCsv(""); setFileName(""); }}>Import another file</button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <section className="panel stack-s">
        <h3>1. Fill in the template</h3>
        <p className="muted small">Download the template, open it in Excel and add one member per row. Format the <b>id_number</b> and <b>cellphone</b> columns as Text so Excel doesn't change them. Then save as CSV (File &gt; Save As &gt; CSV).</p>
        <a className="btn ghost sm" style={{ alignSelf: "flex-start" }} href={`/api/${slug}/import/template`}>Download template</a>
      </section>

      <section className="panel stack-s">
        <h3>2. Upload and check</h3>
        <p className="muted small">Nothing is saved yet. Every row is checked first: ID numbers, plans, premiums, dates and duplicates.</p>
        <label className="btn sm" style={{ alignSelf: "flex-start" }}>
          {busy && !progress ? "Checking…" : fileName ? "Choose another file" : "Choose CSV file"}
          <input type="file" accept=".csv,text/csv" onChange={pick} disabled={busy} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />
        </label>
        {fileName && <span className="muted small">{fileName}</span>}
        {error && <p className="err">{error}</p>}
      </section>

      {rows && (
        <section className="stack">
          <div className="row between">
            <h3>3. Review {counts.all} {counts.all === 1 ? "row" : "rows"}</h3>
            <div className="filters">
              {([["all", "All", counts.all], ["errors", "Need fixing", counts.errors], ["warnings", "With notes", counts.warnings], ["ok", "Ready", counts.ok]] as const).map(([k, l, n]) => (
                <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} style={{ font: "inherit", fontSize: 13, fontWeight: 600, border: "1px solid var(--line)", background: filter === k ? "var(--ink)" : "var(--surface)", color: filter === k ? "var(--bg)" : "var(--muted)", padding: "5px 11px", borderRadius: 999, cursor: "pointer" }}>{l} {n}</button>
              ))}
            </div>
          </div>
          <div className="tablewrap"><table className="num">
            <thead><tr><th>Line</th><th>Member</th><th>Plan</th><th className="r">Premium</th><th>Check</th></tr></thead>
            <tbody>
              {shown.slice(0, 300).map((r) => (
                <tr key={r.line}>
                  <td>{r.line}</td>
                  <td>{r.name}<div className="muted small mono">{r.idMasked}</div></td>
                  <td>{r.planName}</td>
                  <td className="r">{rand(r.premiumCents)}</td>
                  <td style={{ maxWidth: 380 }}>
                    {r.ok ? <span className="chip s-ACTIVE">Ready</span> : <span className="chip s-LAPSED">Needs fixing</span>}
                    {r.errors.map((e, i) => <div key={i} className="err">{e}</div>)}
                    {r.warnings.map((w, i) => <div key={i} className="small" style={{ color: "var(--warn)" }}>{w}</div>)}
                  </td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={5} className="muted">Nothing in this group.</td></tr>}
            </tbody>
          </table></div>
          {shown.length > 300 && <p className="muted small">Showing the first 300 rows of this group.</p>}

          <div className="panel stack-s">
            <h3>4. Import</h3>
            {counts.errors > 0 && <p className="small">{counts.errors} {counts.errors === 1 ? "row needs" : "rows need"} fixing and will be skipped. Fix them in Excel and upload again, or import the ready rows now and the rest later. Already-imported members are skipped automatically.</p>}
            <p className="muted small">Imported members keep their start date, so their waiting period and payment history carry over. No messages are sent to them.</p>
            {progress && <div className="small num">Saving {progress.done} of {progress.total}…<div style={{ height: 8, borderRadius: 4, background: "var(--line)", marginTop: 6 }}><i style={{ display: "block", height: "100%", width: `${(progress.done / progress.total) * 100}%`, background: "var(--accent)", borderRadius: 4 }} /></div></div>}
            <button type="button" className="btn primary" style={{ alignSelf: "flex-start" }} onClick={runImport} disabled={busy || counts.ok === 0}>
              {busy && progress ? "Importing…" : `Import ${counts.ok} ${counts.ok === 1 ? "member" : "members"}`}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
