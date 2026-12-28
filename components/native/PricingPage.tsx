// /pricing/ — Pro and Studio plans, monthly and yearly, both sets in the HTML.

import Link from "next/link";
import { Suspense } from "react";
import { Section, Plans, PlanCard, Faq } from "@/components/Layout";
import { AccountArea } from "@/components/AccountArea";
import { CheckoutNotice } from "./CheckoutNotice";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { ContentSections } from "./SectionFlow";
import { analyzePages } from "@/lib/evidence.mjs";
import { SAMPLE_STORE_URL, SAMPLE_STORE_HTML } from "@/lib/sample-store";
import type { PageProps } from "./page-props";

// The reproducible sample: the same deterministic report the home tool's
// "Try the sample" runs, computed here from the same built-in store markup.
const SAMPLE_REPORT = analyzePages([{ url: SAMPLE_STORE_URL, html: SAMPLE_STORE_HTML }], { variant: "report" });

export default function PricingPage({ route, content, config }: PageProps) {
  const lead = content.sections.find((s) => s.id === "plans");
  const faq = content.sections.find((s) => s.id === "faq");
  const rest = content.sections.filter((s) => s.id !== "plans" && s.id !== "compare" && s.id !== "faq");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <Section id="plans" title={content.h1} lead={content.heroText} level={1}>
          <p>{lead?.body}</p>
          {route.lastModified ? (
            <p className="ss-page-updated">
              Last updated{" "}
              <time dateTime={route.lastModified}>{route.lastModified}</time>
            </p>
          ) : null}
          <Suspense fallback={null}>
            <CheckoutNotice />
          </Suspense>
          <div>
            <h2>What a paid plan adds, on a report you can reproduce</h2>
            <p>
              This is the real report the free tool produces for its built-in sample store —
              the same rows you get in seconds at home. Run it yourself with one click, then
              read below what Pro and Studio add on top of exactly this output.
            </p>
            <p>
              <a href="/#analyzer">Run this sample yourself →</a>
            </p>
            <div className="ss-scroll">
              <table>
                <caption>Sample report: {SAMPLE_REPORT.sourceUrl} — {SAMPLE_REPORT.rows.length} checks</caption>
                <thead><tr><th>Checked area</th><th>What the markup shows</th><th>Confidence</th></tr></thead>
                <tbody>
                  {SAMPLE_REPORT.rows.slice(0, 6).map((row) => (
                    <tr key={row.area + row.label}>
                      <th scope="row">{row.label}</th>
                      <td>{row.finding}</td>
                      <td>{row.confidence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Paid tiers are about keeping and comparing these reports, not about reading
              more of this one store: Pro saves your runs with change diffs between two
              reports of the same store — did the theme version move, did an app
              disappear; Studio keeps that history on your device and puts up to ten
              stores side by side against this same checklist.
            </p>
          </div>
          <Plans
            periods={{ month: "Monthly", year: "Yearly", label: "Billing period" }}
            defaultPeriod="month"
          >
            <PlanCard
              name="Free"
              price="$0"
              period="forever"
              features={["25 analyses a month", "Full evidence report in this browser", "Store URL, paste HTML or local file", "Export reports as JSON and CSV"]}
              action={<a className="ss-secondary" href="/">Use the free tool</a>}
            />
            <PlanCard
              name="Pro"
              price="$1"
              period="first month"
              terms={<>$1 first month, then $9/month · cancel anytime</>}
              billing="month"
              featured
              features={["500 analyses a month", "500 saved reports with change diffs", "Compare 2 stores side by side", "Export reports as JSON and CSV"]}
              action={<a className="ss-secondary" href="/api/pay/checkout?plan=pro" data-shipsite-checkout data-product="pro">Start Pro — $1 first month</a>}
            />
            <PlanCard
              name="Studio"
              price="$1"
              period="first month"
              terms={<>$1 first month, then $19/month · cancel anytime</>}
              billing="month"
              features={["Everything in Pro", "2000 analyses a month", "5000 saved reports with change diffs", "Compare 10 stores side by side"]}
              action={<a className="ss-secondary" href="/api/pay/checkout?plan=studio" data-shipsite-checkout data-product="studio">Start Studio — $1 first month</a>}
            />
            <PlanCard
              name="Pro"
              price="$7.50"
              period="per month, billed yearly"
              terms="billed $90/yr — save 17% — cancel anytime"
              billing="year"
              featured
              features={["500 analyses a month", "500 saved reports with change diffs", "Compare 2 stores side by side", "Export reports as JSON and CSV"]}
              action={<a className="ss-secondary" href="/api/pay/checkout?plan=pro&period=annual" data-shipsite-checkout data-product="pro-annual">Start Pro — $90/yr</a>}
            />
            <PlanCard
              name="Studio"
              price="$15.83"
              period="per month, billed yearly"
              terms="billed $190/yr — save 17% — cancel anytime"
              billing="year"
              features={["Everything in Pro", "2000 analyses a month", "5000 saved reports with change diffs", "Compare 10 stores side by side"]}
              action={<a className="ss-secondary" href="/api/pay/checkout?plan=studio&period=annual" data-shipsite-checkout data-product="studio-annual">Start Studio — $190/yr</a>}
            />
          </Plans>
          {lead?.table ? (
            <div className="ss-scroll">
              <table>
                <caption>{lead.table.caption}</caption>
                <thead>
                  <tr>
                    <th scope="col">Capability</th>
                    {lead.table.columns.map((col) => (
                      <th key={col} scope="col">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lead.table.rows.map((row) => (
                    <tr key={row.cells[0]}>
                      <th scope="row">{row.cells[0]}</th>
                      {row.cells.slice(1).map((cell, i) => (
                        <td key={lead.table!.columns[i]}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <p className="ss-manage-plan">
            Already subscribed?{" "}
            <a href="/api/pay/portal" data-shipsite-billing-portal="true">Manage or cancel subscription</a>
            {" "}— subscribers manage or cancel their plan on the billing portal. If you are not signed in yet, you are routed to sign in first.
          </p>
        </Section>
        {rest.length ? <ContentSections content={{ ...content, sections: rest }} /> : null}
        {faq && content.faq?.length ? (
          <Section id="faq" title={faq.title}>
            {faq.body}
            <Faq items={content.faq.map((f) => ({ question: f.question, answer: f.answer }))} />
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
