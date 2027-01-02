// /methodology/ — Store Analyzer methodology: how public storefront evidence
// is collected, graded and bounded. A content page, not a tool.

import { Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { ContentSections } from "./SectionFlow";
import type { PageProps } from "./page-props";

// The hero copy carries **bold** and [label](href) markup; render it through
// the site's copy renderer so links stay links instead of printing brackets.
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

export default function MethodologyPage({ route, content, config }: PageProps) {
  const firstCta = content.ctas?.[0];
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <header className="ss-page-head" id="methodology-top">
          <h1>{content.h1}</h1>
          <p className="ss-lede">{renderCopy(content.heroText)}</p>
        </header>
        <ContentSections content={content} />
        <Section id="check-problems" title="When a check fails">
          <p>
            When a store address is refused, blocked by robots.txt or comes back Unknown, the{" "}
            <a href="/problems/" data-prose-link="">problems and recovery guide</a>{" "}
            explains each outcome and the next step. To re-run the reading against a live address,
            open the{" "}
            <a href="/shopify-store-checker/" data-prose-link="">shopify store checker</a>.{" "}
          </p>
        </Section>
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
