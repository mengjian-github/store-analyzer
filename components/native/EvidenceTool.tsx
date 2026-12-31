"use client";

// The Store Analyzer tool surface, shared by all four tool pages.
// The page passes the variant (which report to build) and the page's language
// strings; everything the visitor does — URL, paste, local file, sample — runs
// through this one component, on the same engine the Worker uses.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { analyzePages, reportToCsv, reportToJson } from "@/lib/evidence.mjs";
import { SAMPLE_PUBLIC_URL, SAMPLE_STORE_HTML, SAMPLE_STORE_NAME, SAMPLE_STORE_URL } from "@/lib/sample-store";
import type { UiStrings } from "@/lib/ui-strings";
import { Fields, Field, Dropzone, PrimaryAction, Section } from "@/components/Layout";
import { track } from "@/lib/shipsite-events";

export type Variant = "report" | "theme" | "apps" | "checklist";

type Evidence = { signal: string; snippet: string; sourceUrl: string };
type Row = {
  area: string; label: string; finding: string;
  confidence: "observed" | "likely" | "unknown";
  evidence: Evidence[]; sourceUrl: string; lastCheckedAt: string;
};
type Report = { checkedAt: string; sourceUrl: string; pagesChecked: number; note?: string; rows: Row[] };

const PRIVATE_HOST = /(^|\.)(localhost|local|internal|lan|home|invalid)$/i;
const PRIVATE_IP =
  /^(127\.|10\.|0\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|\[::1\]|\[fc|\[fd|\[fe80)/i;

/** A public https storefront address, or a short reason it is not one. */
function checkPublicUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "empty";
  let url: URL;
  try {
    if (!/^https:\/\//i.test(value)) return "scheme";
    url = new URL(value);
    if (url.username || url.password) return "format";
  } catch {
    return "format";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "format";
  if (url.protocol === "http:") return "scheme";
  const host = url.hostname;
  if (PRIVATE_HOST.test(host) || PRIVATE_IP.test(host)) return "private";
  if (!host.includes(".")) return "format";
  return null;
}

const ERROR_CODES: Record<string, string> = {
  empty: "invalid_url", format: "invalid_url", scheme: "not_reachable",
  private: "not_reachable", network: "not_reachable", timeout: "timeout",
  too_large: "too_large", upstream_error: "upstream_error", generic: "upstream_error",
  api_key_missing: "api_key_missing",
  parse_failed: "parse_failed", no_evidence: "no_evidence",
  rate_limited: "rate_limited", blocked: "not_reachable",
  private_host: "private", missing_url: "invalid_url",
};

function errorMessage(t: UiStrings, code: string): string {
  switch (code) {
    case "api_key_missing": return "The analysis service is not connected yet (server API key missing). No report was computed in your browser — please try again once the service is connected.";
    case "empty": case "format": case "scheme": return t.urlError;
    case "private": return "Enter a public https:// store address. Private and local addresses are not supported.";
    case "network": case "not_reachable": return t.errorNetwork;
    case "timeout": return t.errorTimeout;
    case "local_size": return "Choose an HTML file or paste markup up to 2,000,000 characters.";
    case "local_format": return "Paste HTML or choose a saved HTML page with readable markup.";
    case "local_read": return "The file could not be read. Choose a different saved page.";
    case "too_large": return t.errorParse;
    case "parse_failed": case "no_evidence": return t.errorParse;
    case "upstream_error": return t.errorParse;
    default: return t.errorGeneric;
  }
}

function download(name: string, mime: string, text: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function confidenceLabel(t: UiStrings, confidence: Row["confidence"]) {
  return confidence === "observed" ? t.labelObserved : confidence === "likely" ? t.labelLikely : t.labelUnknown;
}

type EvidenceToolProps = {
  variant: Variant;
  t: UiStrings;
  /** The tool frame's anchor; the page's closing action links back to it. */
  id?: string;
  /** Extra content under the tool frame (paywall cards, page-specific notes). */
  after?: ReactNode;
  moreOptions?: ReactNode;
};

const STAGES = (t: UiStrings) => [t.workingFetch, t.workingParse, t.workingMatch];

// The built-in sample, analyzed by the same local engine in this tab: a visible
// working output the visitor can check before running their own input.
const SAMPLE_REPORTS: Partial<Record<Variant, Report>> = {};
function sampleReport(variant: Variant): Report | null {
  if (!SAMPLE_REPORTS[variant]) {
    try {
      const next = analyzePages([{ url: SAMPLE_STORE_URL, html: SAMPLE_STORE_HTML }], { variant }) as Report;
      if (next?.rows?.length) SAMPLE_REPORTS[variant] = next;
    } catch { /* no sample output */ }
  }
  return SAMPLE_REPORTS[variant] ?? null;
}

export function EvidenceTool({ variant, t, id, after, moreOptions }: EvidenceToolProps) {
  const [mode, setMode] = useState<"url" | "paste" | "file">("url");
  const [source, setSource] = useState<"url" | "paste" | "file">("url");
  const [url, setUrl] = useState("");
  const [pages, setPages] = useState(5);
  const [paste, setPaste] = useState("");
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [state, setState] = useState<"idle" | "working" | "result" | "error">("idle");
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [progress, setProgress] = useState(0);
  const [saved, setSaved] = useState<Report | null>(null);
  const [savedNote, setSavedNote] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputVersion = useRef(0);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const stages = STAGES(t);
  const stageIndex = progress < 55 ? 0 : progress < 85 ? 1 : 2;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`sa-compare:${variant}`);
      if (raw) setSaved(JSON.parse(raw));
    } catch { /* no stored comparison */ }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      inputVersion.current++;
      abortRef.current?.abort();
    };
  }, [variant]);

  const stopClock = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }, []);

  const beginClock = useCallback(() => {
    setProgress(2);
    timerRef.current = setInterval(() => {
      setProgress((p) => (p < 92 ? p + (p < 55 ? 4 : p < 85 ? 3 : 1) : p));
    }, 140);
  }, []);

  const finish = useCallback((next: Report) => {
    stopClock();
    setReport(next);
    setProgress(100);
    setState("result");
    setError(null);
    setSavedNote("");
    window.setTimeout(() => resultRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60);
  }, [stopClock]);

  const fail = useCallback((code: string) => {
    stopClock();
    setState("error");
    setError({ code, message: errorMessage(t, code) });
  }, [stopClock, t]);

  // A report belongs to exactly one input, even if a file read or URL fetch finishes late.
  const invalidate = useCallback(() => {
    const version = ++inputVersion.current;
    abortRef.current?.abort();
    abortRef.current = null;
    stopClock();
    setReport(null);
    setSavedNote("");
    setError(null);
    setState("idle");
    setProgress(0);
    return version;
  }, [stopClock]);

  // Analyze local inputs in this tab. Only the public URL mode needs a network request.
  const runLocal = useCallback((kind: "sample" | "paste" | "file", html: string, sourceUrl: string) => {
    invalidate();
    const nextMode = kind === "sample" ? "url" : kind;
    setSource(nextMode);
    setMode(nextMode);
    track("tool_used", { variant, mode: kind });
    if (html.length > 2_000_000) { fail("local_size"); return; }
    if (!/<[a-z][a-z0-9-]*(?:\s|\/?>)/i.test(html)) { fail("local_format"); return; }
    try {
      const next = analyzePages([{ url: sourceUrl.trim().slice(0, 300), html }], { variant }) as Report;
      if (!next.rows.length) { fail("local_format"); return; }
      finish(next);
    } catch {
      fail("local_format");
    }
  }, [invalidate, finish, fail, variant]);

  // URL goes to the server endpoint.
  const runHtml = useCallback((kind: "sample" | "paste" | "file", html: string, sourceUrl: string) => {
    runLocal(kind, html, sourceUrl);
  }, [runLocal]);

  const runUrl = useCallback(async (override?: string) => {
    const version = invalidate();
    setSource("url");
    const problem = checkPublicUrl(override ?? url);
    if (problem) { fail(problem); return; }
    track("tool_used", { variant, mode: "url" });
    const target = (override ?? url).trim();
    setState("working");
    setError(null);
    setReport(null);
    beginClock();
    const controller = new AbortController();
    abortRef.current = controller;
    const clock = window.setTimeout(() => controller.abort(), 45000);
    try {
      const res = await fetch("/api/analyze/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target, variant, pages }),
        signal: controller.signal,
      });
      const payload = await res.json().catch(() => null);
      if (version !== inputVersion.current) return;
      if (!res.ok) {
        fail(payload?.error && ERROR_CODES[payload.error] ? payload.error : res.status === 408 ? "timeout" : "upstream_error");
        return;
      }
      const next = payload?.report as Report | undefined;
      if (!next?.rows?.length) { fail("generic"); return; }
      finish(next);
    } catch (err) {
      if (version === inputVersion.current) fail(controller.signal.aborted ? "timeout" : "network");
    } finally {
      window.clearTimeout(clock);
    }
  }, [url, variant, pages, beginClock, finish, fail, invalidate]);

  const pickFile = useCallback(async (picked: File | null | undefined) => {
    if (!picked) return;
    const version = invalidate();
    setFile(null);
    setMode("file");
    setSource("file");
    if (picked.size > 8_000_000) { fail("local_size"); return; }
    try {
      const text = await picked.text();
      if (version !== inputVersion.current) return;
      if (text.length > 2_000_000) { fail("local_size"); return; }
      if (!text.trim()) { fail("local_format"); return; }
      setFile({ name: picked.name, text });
    } catch {
      if (version === inputVersion.current) fail("local_read");
    }
  }, [invalidate, fail]);

  const saveComparison = useCallback(() => {
    if (!report) return;
    try {
      window.localStorage.setItem(`sa-compare:${variant}`, JSON.stringify(report));
      setSaved(report);
      setSavedNote(t.compareHint);
    } catch { /* storage unavailable */ }
  }, [report, variant, t]);

  const clearComparison = useCallback(() => {
    try { window.localStorage.removeItem(`sa-compare:${variant}`); } catch { /* ignore */ }
    setSaved(null);
    setSavedNote("");
  }, [variant]);

  const jtbdProps = { "data-jtbd-action": "analyze" } as const;
  const sample = sampleReport(variant);
  const ready = mode === "url" ? url.trim().length > 0 : mode === "paste" ? paste.trim().length > 0 : Boolean(file);
  const slug = report?.sourceUrl?.replace(/^https?:\/\//, "").replace(/[^\w.-]+/g, "-") || "report";

  return (
    <div data-variant={variant}>
      <section id={id} className="ss-tool" data-operation="analyze" data-capability={{ report: "store-evidence-report", theme: "shopify-theme-detector", apps: "shopify-app-detector", checklist: "shopify-store-checker" }[variant]} data-state={state} data-error={state === "error" ? (error ? ERROR_CODES[error.code] ?? "upstream_error" : undefined) : undefined} aria-label={t.resultsLabel}>
        {/* Source mode: the ways a visitor brings a storefront in — URL,
            pasted HTML, a saved local file, or the built-in sample store. */}
        <fieldset className="sa-modes" data-tool-input="source-mode" aria-label="Input source">
          {([["url", t.urlLabel, "URL"], ["paste", t.pasteLabel, "HTML"], ["file", "Local file", "File"]] as const).map(
            ([value, label, shortLabel]) => (
              <label
                key={value}
                className={`sa-mode${source === value ? " is-active" : ""}`}
              >
                <input
                  type="radio"
                  className="sa-visually-hidden"
                  name={`${id ?? variant}-source-mode`}
                  value={value}
                  aria-label={label}
                  checked={source === value}
                  onChange={() => {
                    invalidate();
                    setMode(value);
                    setSource(value);
                  }}
                />
                <span className="sa-mode-full">{label}</span>
                <span className="sa-mode-short">{shortLabel}</span>
              </label>
            ),
          )}
        </fieldset>

        {/* Preserve edits on mode changes without exposing inactive controls. */}
          <div className="sa-input sa-url-panel" hidden={mode !== "url"}>
            <label className="sa-label" htmlFor={`${id ?? variant}-url`}>{t.urlLabel}</label>
            <div className="sa-url-row">
              <input
                id={`${id ?? variant}-url`}
                className="sa-input-field"
                type="url"
                data-tool-input="url"
                inputMode="url"
                autoComplete="url"
                placeholder={t.urlPlaceholder}
                value={url}
                onChange={(e) => { invalidate(); setMode("url"); setSource("url"); setUrl(e.target.value); }}
                onKeyDown={(e) => { if (e.key === "Enter" && ready && state !== "working") void runUrl(); }}
                aria-invalid={state === "error" && (error?.code === "empty" || error?.code === "format" || error?.code === "scheme" || error?.code === "private")}
              />
              <PrimaryAction
                {...(mode === "url" ? jtbdProps : {})}
                className="sa-run"
                aria-disabled={!ready || state === "working"}
                aria-busy={state === "working"}
                type="button"
                onClick={() => {
                  if (!ready) { document.getElementById(`${id ?? variant}-url`)?.focus(); return; }
                  if (state === "working") return;
                  void runUrl();
                }}
              >
                {!ready ? "Enter a store URL" : state === "working" ? t.runPending : t.runLabel}
              </PrimaryAction>
            </div>
            <div className="sa-sample-row">
              <span className="sa-sample-tag">Sample</span>
              <button
                type="button"
                className="sa-linklike sa-sample"
                data-shipsite-sample="url"
                data-demo-sample
                onClick={() => { if (state === "working") return; invalidate(); setSource("url"); setMode("url"); setUrl(SAMPLE_PUBLIC_URL); void runUrl(SAMPLE_PUBLIC_URL); }}
              >
                {t.sampleUrlLabel}
              </button>
            </div>
            <p className="sa-hint">{t.urlHint}</p>
          </div>

        <form
          hidden={mode !== "paste"}
          className="sa-input sa-paste-panel"
          id={`${id ?? variant}-form`}
          onSubmit={(e) => {
            e.preventDefault();
            if (state === "working") return;
            if (mode !== "paste") return;
            if (paste.trim()) { runHtml("paste", paste, "pasted page"); return; }
            document.getElementById(`${id ?? variant}-paste`)?.focus();
          }}
        >
            <label className="sa-label" htmlFor={`${id ?? variant}-paste`}>Paste a page's HTML</label>
            <textarea
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && ready && state !== "working") runHtml("paste", paste, "pasted page"); }}
              id={`${id ?? variant}-paste`}
              className="sa-input-field sa-paste"
              rows={6}
              placeholder="<!doctype html> …"
              value={paste}
              data-tool-input="html"
              onChange={(e) => { invalidate(); setMode("paste"); setSource("paste"); setPaste(e.target.value); }}
            />
            <PrimaryAction
              {...(mode === "paste" ? jtbdProps : {})}
              className="sa-run"
              type="submit"
              form={`${id ?? variant}-form`}
              aria-disabled={!ready || state === "working"}
              aria-busy={state === "working"}
            >
              {!ready ? "Paste page HTML first" : state === "working" ? t.runPending : t.runLabel}
            </PrimaryAction>
            <div className="sa-sample-row">
              <span className="sa-sample-tag">Sample</span>
              <button
                type="button"
                className="sa-linklike sa-sample"
                data-shipsite-sample="paste"
                data-demo-sample
                onClick={() => { if (state === "working") return; invalidate(); setMode("paste"); setSource("paste"); setPaste(SAMPLE_STORE_HTML); runHtml("paste", SAMPLE_STORE_HTML, SAMPLE_STORE_URL); }}
              >
                {t.samplePasteLabel ?? "Try the sample page"}
              </button>
            </div>
            <p className="sa-hint">Analyzed in this tab. Your HTML stays on this device.</p>
          </form>

        <div className="sa-input sa-file-panel" hidden={mode !== "file"}>
            <Dropzone
              over={dragOver}
              file={
                <input
                  id="html-file"
                  data-tool-input="html-file"
                  data-tool-mode={mode}
                  required
                  type="file"
                  aria-label="Local HTML file"
                  accept=".html,.htm,.txt,text/html,text/plain"
                  onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ""; if (f) void pickFile(f); }}
                />
              }
              choose="Choose file"
            >
              <div
                className={`sa-drop${dragOver ? " is-over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  void pickFile(e.dataTransfer.files?.[0]);
                }}
              >
                {!file ? <p>Drop a saved page (.html) here, or choose a file</p> : null}
                {file ? <p className="sa-filemeta">{file.name} · {Math.max(1, Math.round(file.text.length / 1024))} KB</p> : null}
              </div>
            </Dropzone>
            <PrimaryAction
              {...(mode === "file" ? jtbdProps : {})}
              className="sa-run"
              type="button"
              aria-disabled={!ready || state === "working"}
              aria-busy={state === "working"}
              onClick={() => { if (file && state !== "working") runHtml("file", file.text, file.name); }}
            >
              {!ready ? "Choose an HTML file" : state === "working" ? t.runPending : t.runLabel}
            </PrimaryAction>
            <p className="sa-hint">Your file stays on this device.</p>
          </div>

        {state === "working" ? (
          <div className="sa-working">
            <div className="sa-progress" role="progressbar" aria-label={t.progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
              <div className="sa-progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <ol className="sa-stages" aria-hidden="true">
              {stages.map((label, index) => (
                <li key={label} className={index === stageIndex ? "is-current" : index < stageIndex ? "is-done" : ""}>{label}</li>
              ))}
            </ol>
            <span aria-live="polite" className="sa-visually-hidden">{stages[stageIndex]}</span>
          </div>
        ) : null}

        {state === "error" && error ? (
          <div className="sa-error" role="alert">
            <p>{error.message}</p>
            <button type="button" className="sa-linklike" onClick={() => { setError(null); setState("idle"); setProgress(0); }}>
              {t.retryLabel}
            </button>
          </div>
        ) : null}

        {state !== "result" && sample ? (
          <div className="sa-sample-out" data-demo-result="sample">
            <p className="sa-report-source">Sample output · built-in sample storefront, analyzed in this tab</p>
            <ul className="sa-sample-rows">
              {sample.rows.map((row) => (
                <li key={row.area}>
                  <span className={`sa-chip sa-chip-${row.confidence}`}>{row.label}</span>{" "}
                  <span className="sa-finding">{row.finding}</span>
                </li>
              ))}
            </ul>
            <p className="sa-hint">This is the fixed sample, not your input. Run your own URL, HTML or file above to see your report here.</p>
          </div>
        ) : null}

        {state === "result" && report ? (
          <div className="sa-result" ref={resultRef} data-tool-output="report">
            <div className="sa-report-head">
              <p className="sa-report-source">
                {report.sourceUrl || "Local page"} · <time dateTime={report.checkedAt}>{new Date(report.checkedAt).toLocaleString()}</time>
              </p>
              <p className="sa-coverage">
                <strong>{t.coverageLabel}:</strong> {t.coverageValue.replace("{n}", String(report.pagesChecked))}
              </p>
              {report.note ? <p className="sa-note">{report.note}</p> : null}
            </div>
            <div className="ss-scroll">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th scope="col">{t.tableCheck}</th>
                    <th scope="col">{t.tableValue}</th>
                    <th scope="col">{t.tableEvidence}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row) => (
                    <tr key={row.area}>
                      <th scope="row">{row.label}</th>
                      <td>
                        <span className={`sa-chip sa-chip-${row.confidence}`}>{confidenceLabel(t, row.confidence)}</span>
                        <span className="sa-finding">{row.finding}</span>
                      </td>
                      <td>
                        {row.evidence.length ? (
                          <details className="sa-evidence">
                            <summary>{row.evidence.length} {t.evidenceLabel.toLowerCase()}</summary>
                            <ul>
                              {row.evidence.map((entry, index) => (
                                <li key={`${entry.signal}-${index}`}>
                                  <span className="sa-evidence-signal">{entry.signal}</span>
                                  <code>{entry.snippet}</code>
                                  <span className="sa-evidence-src">{entry.sourceUrl}</span>
                                </li>
                              ))}
                            </ul>
                          </details>
                        ) : <span className="sa-none">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="sa-actions">
              <button type="button" className="sa-secondary" onClick={() => { download(`${slug}.json`, "application/json", reportToJson(report)); track("export", { variant, format: "json" }); }}>
                {t.downloadJson}
              </button>
              <button type="button" className="sa-secondary" onClick={() => { download(`${slug}.csv`, "text/csv", reportToCsv(report)); track("export", { variant, format: "csv" }); }}>
                {t.downloadCsv}
              </button>
              <button type="button" className="sa-secondary" onClick={saveComparison}>{t.compareReplace}</button>
              <button type="button" className="sa-linklike" onClick={() => { invalidate(); setSource(mode); }}>
                {t.runAgain}
              </button>
            </div>
            <p className="sa-note sa-feedback">
              Did this report help? <a href="/contact/">Tell us what you think</a>
            </p>
            {saved ? (
              <div className="sa-compare">
                <h3>{t.compareLabel}</h3>
                <div className="ss-scroll">
                  <table className="sa-table sa-table-compare">
                    <thead>
                      <tr>
                        <th scope="col">{t.tableCheck}</th>
                        <th scope="col">{t.tableValue}</th>
                        <th scope="col">{t.compareLabel}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.rows.map((row) => {
                        const past = saved.rows.find((item) => item.area === row.area);
                        return (
                          <tr key={row.area}>
                            <th scope="row">{row.label}</th>
                            <td data-column={t.tableValue}>{row.finding}</td>
                            <td data-column={t.compareLabel}>{past ? past.finding : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="sa-note">
                  {saved.sourceUrl} · <time dateTime={saved.checkedAt}>{new Date(saved.checkedAt).toLocaleString()}</time>{" "}
                  <button type="button" className="sa-linklike" onClick={clearComparison}>{t.clearLabel} {t.compareLabel.toLowerCase()}</button>
                </p>
              </div>
            ) : null}
            {savedNote ? <p className="sa-note">{savedNote}</p> : null}
          </div>
        ) : null}

        {moreOptions ? (
          <details className="ss-tool-more">
            <summary>{t.moreOptions}</summary>
            <div className="ss-tool-part">{moreOptions}</div>
          </details>
        ) : null}
      </section>
      {after}
    </div>
  );
}
