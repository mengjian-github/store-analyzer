// /methodology/ — Store Analyzer methodology: how public storefront evidence
// is collected, graded and bounded. A content page, not a tool.

import { Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { ContentSections } from "./SectionFlow";
import type { PageProps } from "./page-props";

export default function MethodologyPage({ route, content, config }: PageProps) {
  const firstCta = content.ctas?.[0];
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <Section id="methodology-top" title={content.h1} lead={content.heroText}>
          {null}
        </Section>
        <ContentSections content={content} />
        {firstCta ? (
          <Section id="methodology-cta">
            <p className="ss-lede">
              <a className="ss-primary ss-button" href={firstCta.href}>
                {firstCta.label}
              </a>
            </p>
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
