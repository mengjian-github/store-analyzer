// /pricing/ — Pro and Studio plans, monthly and yearly, both sets in the HTML.

import Link from "next/link";
import { Section, Plans, PlanCard, Faq } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { ContentSections } from "./SectionFlow";
import type { PageProps } from "./page-props";

const checkout = (plan: string, offer: string) => ({
  href: `/api/pay/checkout?plan=${plan}`,
  "data-shipsite-checkout": "",
  "data-product": plan,
  "data-shipsite-cta": "",
  "data-shipsite-moment": "page",
  "data-shipsite-offer": offer,
});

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
          <Plans
            periods={{ month: "Monthly", year: "Yearly", label: "Billing period" }}
            defaultPeriod="month"
          >
            <PlanCard
              name="Free"
              price="$0"
              period="forever"
              billing="month"
              features={["1 store URL report per day", "Paste HTML or a local file — unlimited", "3 saved runs in this browser", "Theme, app and checklist tools included"]}
              action={<a className="ss-secondary" href="#main">Use the free tool</a>}
            />
            <PlanCard
              name="Pro"
              price="$1"
              period="first month"
              terms={<>then <s>$9/mo</s> $9/mo · cancel anytime</>}
              billing="month"
              featured
              features={["Unlimited URL reports per day", "20 pages read per run (free reads 5)", "Unlimited saved runs with change diffs", "Export reports as JSON and CSV"]}
              action={<a className="ss-primary" {...checkout("pro", "intro-first-month")}>Start Pro — $1 first month</a>}
            />
            <PlanCard
              name="Studio"
              price="$1"
              period="first month"
              terms={<>then <s>$19/mo</s> $19/mo · cancel anytime</>}
              billing="month"
              features={["Everything in Pro", "40 pages read per run", "Side-by-side store comparison", "Report history kept on your account"]}
              action={<a className="ss-primary" {...checkout("studio", "intro-first-month")}>Start Studio — $1 first month</a>}
            />
            <PlanCard
              name="Pro"
              price="$7.50"
              period="per month, billed yearly"
              terms="billed $90/yr — save $18 a year"
              billing="year"
              featured
              features={["Unlimited URL reports per day", "20 pages read per run", "Unlimited saved runs with change diffs", "Export reports as JSON and CSV"]}
              action={<a className="ss-primary" {...checkout("pro-yearly", "yearly")}>Start Pro yearly</a>}
            />
            <PlanCard
              name="Studio"
              price="$15.83"
              period="per month, billed yearly"
              terms="billed $190/yr — save $38 a year"
              billing="year"
              features={["Everything in Pro", "40 pages read per run", "Side-by-side store comparison", "Report history kept on your account"]}
              action={<a className="ss-primary" {...checkout("studio-yearly", "yearly")}>Start Studio yearly</a>}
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
                  <tr><th>URL reports per day</th><td>1</td><td>Unlimited</td><td>Unlimited</td></tr>
                  <tr><th>Pages read per run</th><td>5</td><td>20</td><td>40</td></tr>
                  <tr><th>Paste HTML / local file</th><td>Unlimited</td><td>Unlimited</td><td>Unlimited</td></tr>
                  <tr><th>Saved runs</th><td>3 in this browser</td><td>Unlimited</td><td>Unlimited, on your account</td></tr>
                  <tr><th>Export JSON / CSV</th><td>—</td><td>Yes</td><td>Yes</td></tr>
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
