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
  const compare = content.sections.find((s) => s.id === "compare");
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
              more of this one store: Pro saves every run and shows what changed between
              two reports of the same store — did the theme version move, did an app
              disappear; Studio keeps that history on your account and puts up to four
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
              billing="month"
              features={["25 store analyses a month", "1 store URL report per day", "Paste HTML or a local file any time", "3 saved runs in this browser", "Theme, app and checklist tools included"]}
              action={<a className="ss-secondary" href="#main">Use the free tool</a>}
            />
            <PlanCard
              name="Pro"
              price="$1"
              period="first month"
              terms={<>then $9/mo · cancel anytime</>}
              billing="month"
              featured
              features={["25 analyses a month", "Every run saved with change diffs", "Compare 2 stores side by side", "Export reports as JSON and CSV"]}
              action={<a className="ss-secondary" href="/api/pay/checkout?plan=pro" data-shipsite-checkout data-product="pro">Start Pro — $1 first month</a>}
            />
            <PlanCard
              name="Studio"
              price="$1"
              period="first month"
              terms={<>then $19/mo · cancel anytime</>}
              billing="month"
              features={["Everything in Pro", "40 store pages read per run", "Compare 4 stores side by side", "Report history kept on your account"]}
              action={<a className="ss-secondary" href="/api/pay/checkout?plan=studio" data-shipsite-checkout data-product="studio">Start Studio — $1 first month</a>}
            />
            <PlanCard
              name="Pro"
              price="$7.50"
              period="per month, billed yearly"
              terms="billed $90/yr — save $18 a year"
              billing="year"
              featured
              features={["Everything in the monthly Pro plan"]}
              action={<a className="ss-secondary" href="/api/pay/checkout?plan=pro-annual" data-shipsite-checkout data-product="pro-annual">Start Pro — $90/yr</a>}
            />
            <PlanCard
              name="Studio"
              price="$15.83"
              period="per month, billed yearly"
              terms="billed $190/yr — save $38 a year"
              billing="year"
              features={["Everything in the monthly Studio plan"]}
              action={<a className="ss-secondary" href="/api/pay/checkout?plan=studio-annual" data-shipsite-checkout data-product="studio-annual">Start Studio — $190/yr</a>}
            />
          </Plans>
          <p className="ss-manage-plan">
            Already subscribed?{" "}
            <a href="/api/pay/portal" data-shipsite-billing-portal="true">Manage or cancel subscription</a>
            {" "}— subscribers manage or cancel their plan on the billing portal. If you are not signed in yet, you are routed to sign in first.
          </p>
        </Section>
        {compare ? (
          <Section id="compare" title={compare.title}>
            {compare.body}
            <div className="ss-scroll">
              <table>
                <caption>What each plan reads and keeps</caption>
                <thead><tr><th>Capability</th><th>Free</th><th>Pro</th><th>Studio</th></tr></thead>
                <tbody>
                  <tr><th>Analyses per month</th><td>25 a month</td><td>Unlimited</td><td>Unlimited</td></tr>
                  <tr><th>Store pages read per run</th><td>5</td><td>20</td><td>40</td></tr>
                  <tr><th>Saved report history</th><td>Current run, in this browser</td><td>Every run kept, with change diffs</td><td>Every run kept, with change diffs</td></tr>
                  <tr><th>Stores per comparison</th><td>—</td><td>2</td><td>4</td></tr>
                  <tr><th>Change diff between reports</th><td>—</td><td>Yes</td><td>Yes</td></tr>
                  <tr><th>Export JSON and CSV</th><td>Yes</td><td>Yes</td><td>Yes</td></tr>
                  <tr><th>Price</th><td>$0</td><td>$9/mo or $90/yr</td><td>$19/mo or $190/yr</td></tr>
                </tbody>
              </table>
            </div>
          </Section>
        ) : null}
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
