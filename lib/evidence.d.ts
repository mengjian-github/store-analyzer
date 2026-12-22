/** Types for the shared evidence engine (lib/evidence.mjs), used by the client tool and the Worker alike. */

export type EvidenceEntry = {
  signal: string;
  snippet: string;
  sourceUrl: string;
};

export type Confidence = "observed" | "likely" | "unknown";

export type EvidenceRow = {
  area: string;
  label: string;
  finding: string;
  confidence: Confidence;
  evidence: EvidenceEntry[];
  sourceUrl?: string;
  lastCheckedAt?: string;
};

export type EvidenceReport = {
  checkedAt: string;
  sourceUrl: string;
  pagesChecked: number;
  note?: string;
  rows: EvidenceRow[];
};

export type AnalyzedPage = { url: string; html: string };

export function rowsForVariant(variant: string): string[];
export function analyzePages(pages: AnalyzedPage[], options?: { variant?: string }): EvidenceReport;
export function reportToCsv(report: EvidenceReport): string;
export function reportToJson(report: EvidenceReport): string;
