// /problems/ — Public Shopify markup check: what it can settle, and how to
// recover when it fails. A content guide, not a tool.

import { Faq, Section } from "@/components/Layout";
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

export default function ProblemsPage({ route, content, config }: PageProps) {
  const primaryCta = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];
  const otherCtas = (content.ctas ?? []).filter((cta) => cta !== primaryCta);
  const hasFaqSection = content.sections.some((section) => section.id === "faq");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <header className="ss-page-head" id="problems-top">
          <h1>{content.h1}</h1>
          <p className="ss-lede">{renderCopy(content.heroText)}</p>
        </header>
        <ContentSections content={content} />
        {content.faq?.length && !hasFaqSection ? (
          <Section id="questions" title="Questions">
            <Faq items={content.faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
          </Section>
        ) : null}
        {primaryCta ? (
          <Section id="problems-cta">
            <p className="ss-lede">
              <a className="ss-primary ss-button" href={primaryCta.href}>
                {primaryCta.label}
              </a>
            </p>
            {otherCtas.length ? (
              <p>
                {otherCtas.map((cta, index) => (
                  <span key={cta.href}>
                    {index > 0 ? " · " : null}
                    <a href={cta.href} data-prose-link="">{cta.label}</a>
                  </span>
                ))}
              </p>
            ) : null}
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
