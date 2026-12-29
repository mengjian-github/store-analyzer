"use client";

import { useState } from "react";
import { Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import type { PageContent, PageSection } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";
import { CheckoutNotice } from "./CheckoutNotice";
import { ContentSections } from "./SectionFlow";
import { track } from "@/lib/shipsite-events";

function renderCopy(value: string) {
  const text = String(value ?? "");
  const chunks = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return chunks.map((chunk, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(chunk);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(chunk);
    if (!link) return chunk;
    const label = link[1];
    const href = link[2];
    if (href.startsWith("https://")) {
      return <a key={index} href={href} data-prose-link="" rel="nofollow noopener" target="_blank">{label}</a>;
    }
    return <a key={index} href={href} data-prose-link="">{label}</a>;
  });
}

type Route = Parameters<typeof SiteHeader>[0]["route"];
type PageProps = { route: Route; content: PageContent; config: SiteConfig };

function findItem(section: PageSection | undefined, names: string[]) {
  return section?.items?.find((item) => names.some((n) => item.title.toLowerCase().startsWith(n.toLowerCase())));
}

function CheckoutLink({
  href,
  product,
  offer,
  children,
}: {
  href: string;
  product: string;
  offer: string;
  children: React.ReactNode;
}) {
  return (
    <a
      className="ss-primary ss-button sa-checkout-btn"
      href={href}
      data-shipsite-checkout
      data-product={product}
      data-shipsite-cta
      data-shipsite-moment="page"
      data-shipsite-offer={offer}
      onClick={() => track("cta_click", { moment: "page", product, offer })}
    >
      {children}
    </a>
  );
}

export default function PricingPage({ route, content, config }: PageProps) {
  const [billing, setBilling] = useState<"month" | "year">("month");
  const plansSection = content.sections[0];
  const rest = content.sections.slice(1);

  const freeItem = findItem(plansSection, ["Free"]);
  const proItem = findItem(plansSection, ["Pro monthly", "Pro"]);
  const proYearItem = findItem(plansSection, ["Pro annual", "Pro yearly", "Pro yearly"]);
  const studioItem = findItem(plansSection, ["Studio monthly", "Studio"]);
  const studioYearItem = findItem(plansSection, ["Studio annual", "Studio yearly"]);

  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="sa-pricing">
        <section className="sa-pricing-hero">
          <h1>{content.h1}</h1>
          <p className="sa-lead">{renderCopy(content.heroText)}</p>
          <CheckoutNotice />
          <p className="sa-price-note sa-updated-line">
            <time dateTime="2026-12-28">Pricing last updated 28 December 2026</time>
          </p>
          <p className="sa-portal-line">
            <a href="/api/pay/portal" data-shipsite-billing-portal className="ss-button sa-portal-link">Manage or cancel your plan</a>
            {" "}
            <span>Opens the billing portal of your signed-in account.</span>
          </p>
        </section>

        <Section id={plansSection?.id ?? "pricing-plans"} title={plansSection?.title ?? "Plans"}>
            {plansSection?.body ? <p>{plansSection.body}</p> : null}
            <div className="sa-billing-toggle" role="group" aria-label="Billing period">
              <button
                type="button"
                aria-pressed={billing === "month"}
                className={billing === "month" ? "is-active" : ""}
                onClick={() => setBilling("month")}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={billing === "year"}
                className={billing === "year" ? "is-active" : ""}
                onClick={() => setBilling("year")}
              >
                Annual · 17% off the regular monthly price
              </button>
            </div>

            <div className="sa-pricing-grid" data-pricing-tiers>
              <article className="sa-plan-card" data-plan-card="free">
                <h3>Free</h3>
                <div className="sa-price-row">
                  <strong>$0</strong>
                  <span className="sa-price-note">forever</span>
                </div>
                {freeItem ? <p className="sa-plan-copy">{freeItem.body}</p> : null}
                <div className="sa-plan-actions">
                  <a className="sa-secondary sa-checkout-btn" href="/#analyzer">
                    Use the free tool
                  </a>
                </div>
              </article>

              <article className="sa-plan-card is-featured" data-plan-card="pro">
                <span className="sa-tier-badge">Best value</span>
                <h3>Pro</h3>
                <div className="sa-price-set" data-price-monthly="$9" data-price-annual="$15.83" hidden={billing !== "month"}>
                  <div className="sa-price-row">
                    <strong>$9</strong>
                    <s>$19</s>
                    <span className="sa-price-note">first month, then $19/month</span>
                  </div>
                  {proItem ? <p className="sa-plan-copy">{proItem.body}</p> : null}
                  <div className="sa-plan-actions">
                    <CheckoutLink
                      href="/api/pay/checkout?plan=pro"
                      product="pro"
                      offer="pro-intro"
                    >
                      Get Pro at the first-month offer
                    </CheckoutLink>
                  </div>
                  <p className="sa-price-terms">$9 for the first month, then $19 billed monthly. Intro offer for first-time subscribers.</p>
                </div>
                <div className="sa-price-set" data-price-monthly="$9" data-price-annual="$15.83" hidden={billing !== "year"}>
                  <div className="sa-price-row">
                    <strong>$15.83</strong>
                    <span className="sa-price-note">per month</span>
                  </div>
                  <p className="sa-save-line">Year one: save $28 — $190 vs $218 billed monthly ($9 intro month + 11 × $19)</p>
                  {proYearItem ? <p className="sa-plan-copy">{proYearItem.body}</p> : null}
                  <div className="sa-plan-actions">
                    <CheckoutLink
                      href="/api/pay/checkout?plan=pro-annual"
                      product="pro-annual"
                      offer="regular"
                    >
                      Get Pro annual — $190/year
                    </CheckoutLink>
                  </div>
                  <p className="sa-price-terms">Billed $190 once a year. The 17% compares with the regular monthly price ($19/month, $228 over a year); with the first-month intro offer your first year on monthly billing is $218, so the annual plan saves $28 in year one.</p>
                </div>
              </article>

              <article className="sa-plan-card" data-plan-card="studio">
                <h3>Studio</h3>
                <div className="sa-price-set" data-price-monthly="$39" data-price-annual="$32.50" hidden={billing !== "month"}>
                  <div className="sa-price-row">
                    <strong>$39</strong>
                    <span className="sa-price-note">per month</span>
                  </div>
                  {studioItem ? <p className="sa-plan-copy">{studioItem.body}</p> : null}
                  <div className="sa-plan-actions">
                    <CheckoutLink
                      href="/api/pay/checkout?plan=studio"
                      product="studio"
                      offer="regular"
                    >
                      Start Studio monthly
                    </CheckoutLink>
                  </div>
                  <p className="sa-price-terms">$39 billed monthly. No first-month discount on Studio.</p>
                </div>
                <div className="sa-price-set" data-price-monthly="$39" data-price-annual="$32.50" hidden={billing !== "year"}>
                  <div className="sa-price-row">
                    <strong>$32.50</strong>
                    <span className="sa-price-note">per month</span>
                  </div>
                  <p className="sa-save-line">Save 17% · $390 a year vs $468 at the regular $39/month</p>
                  {studioYearItem ? <p className="sa-plan-copy">{studioYearItem.body}</p> : null}
                  <div className="sa-plan-actions">
                    <CheckoutLink
                      href="/api/pay/checkout?plan=studio-annual"
                      product="studio-annual"
                      offer="regular"
                    >
                      Start Studio annual — $390/year
                    </CheckoutLink>
                  </div>
                  <p className="sa-price-terms">Billed $390 once a year — 17% less than twelve months at the regular $39/month ($468).</p>
                </div>
              </article>
            </div>
        </Section>

        <ContentSections content={{ ...content, sections: rest }} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
