"use client";

// The owner's production measurement tags (GA4, Microsoft Clarity, Google Tag
// Manager, Cloudflare Web Analytics, Plausible), read from
// lib/site-config.json's analyticsTags and appended to <head> on the production
// build only. The component renders nothing: every tag is created as an
// ordinary element in the effect, never as injected script text, and every URL
// it names comes from the config or from one of the fixed vendor addresses
// below — this file names no other address.
//
// Shipsite keeps analyticsTags current, so a tag missing from the config is
// simply not loaded. No tag (or a preview build) appends nothing at all.

import { useEffect } from "react";
import siteConfig from "@/lib/site-config.json";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

const tags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags;

/** Append one vendor script to <head>, skipping an empty src. */
function appendScript(src: string, attrs: Record<string, string> = {}): void {
  if (!src) return;
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

function loadGa4(id: string): void {
  // Ordinary bootstrap code, not script text: the queue and config call must
  // exist before the loader runs.
  const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
  w.dataLayer = w.dataLayer || [];
  w.gtag = function gtag() {
    w.dataLayer!.push(Array.from(arguments));
  };
  w.gtag("js", new Date());
  w.gtag("config", id);
  appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`);
}

function loadClarity(id: string): void {
  const w = window as unknown as { clarity?: (...args: unknown[]) => void };
  w.clarity = function clarity() {
    const self = w.clarity as unknown as { q?: unknown[] };
    self.q = self.q || [];
    self.q.push(Array.from(arguments));
  };
  appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(id)}`);
}

function loadGtm(id: string): void {
  const w = window as unknown as { dataLayer?: unknown[] };
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`);
}

function loadCloudflare(token: string): void {
  appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
    "data-cf-beacon": JSON.stringify({ token }),
  });
}

function loadPlausible(src: string, domain?: string): void {
  try {
    // Only the https address the config states is ever loaded.
    if (new URL(src).protocol !== "https:") return;
  } catch {
    return;
  }
  appendScript(src, domain ? { "data-domain": domain } : {});
}

export function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    if (!tags) return;
    if (tags.ga4) loadGa4(tags.ga4);
    if (tags.clarity) loadClarity(tags.clarity);
    if (tags.gtm) loadGtm(tags.gtm);
    if (tags.cloudflare) loadCloudflare(tags.cloudflare);
    if (tags.plausible?.src) loadPlausible(tags.plausible.src, tags.plausible.domain);
  }, []);

  return null;
}
