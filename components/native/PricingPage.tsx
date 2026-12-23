// /pricing/ — Pro and Studio plans, monthly and yearly, both sets in the HTML.

import Link from "next/link";
import { Section, Plans, PlanCard, Faq } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { ContentSections } from "./SectionFlow";
import type { PageProps } from "./page-props";

// Free-first launch: no checkout links until the payment platform is connected.
// Paid plans stay listed as "Coming soon" with nothing to buy today.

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
              terms={<>then <s>$9/mo</s> $9/mo · cancel anytime</>}
              billing="month"
              featured
              features={["25 analyses a month", "Every run saved with change diffs", "Compare 2 stores side by side", "Export reports as JSON and CSV"]}
              action={<span className="ss-secondary ss-coming-soon" aria-disabled="true">Coming soon</span>}
            />
            <PlanCard
              name="Studio"
              price="$1"
              period="first month"
              terms={<>then <s>$19/mo</s> $19/mo · cancel anytime</>}
              billing="month"
              features={["Everything in Pro", "40 store pages read per run", "Compare 4 stores side by side", "Report history kept on your account"]}
              action={<span className="ss-secondary ss-coming-soon" aria-disabled="true">Coming soon</span>}
            />
            <PlanCard
              name="Pro"
              price="$7.50"
              period="per month, billed yearly"
              terms="billed $90/yr — save $18 a year"
              billing="year"
              featured
              features={["Everything in the monthly Studio plan"]}
              action={<span className="ss-secondary ss-coming-soon" aria-disabled="true">Coming soon</span>}
            />
            <PlanCard
              name="Studio"
              price="$15.83"
              period="per month, billed yearly"
              terms="billed $190/yr — save $38 a year"
              billing="year"
              features={["Everything in the monthly Studio plan"]}
              action={<span className="ss-secondary ss-coming-soon" aria-disabled="true">Coming soon</span>}
            />
          </Plans>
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
