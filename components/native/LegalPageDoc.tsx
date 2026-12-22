import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Section, Faq, Closing, inline } from "@/components/Layout";
import { ContentSections } from "./SectionFlow";
import type { PageProps } from "./page-props";

/**
 * Every document-style page (Privacy, Terms, Cookies, Refund, Shipping and
 * Returns) shares this shell: the site chrome, one h1 naming the page, its
 * approved lead, the frozen sections in order, the FAQ and a closing action
 * back to the tool — the page's own copy, never invented here.
 */
export function LegalDoc({ route, content, config, children }: PageProps & { children?: React.ReactNode }) {
  const toolPath = config.routes.find((r) => r.routeArchetype === "tool" || r.routeArchetype === "home_tool")?.path
    ?? config.nav.find((item) => item.href === "/shopify-theme-detector/")?.href
    ?? "/";
  const toolNav = config.nav.find((item) => item.href === toolPath);
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main className="ss-main" id="main">
        <div className="ss-container">
          <header className="ss-page-head">
            <h1>{content.h1}</h1>
            <p className="ss-lede">{inline(content.heroText)}</p>
            {content.ctas?.length ? (
              <p className="ss-actions">
                {content.ctas.map((cta) => (
                  <a key={cta.href + cta.label} className="ss-btn ss-btn-primary" href={cta.href}>{cta.label}</a>
                ))}
              </p>
            ) : toolNav ? (
              <p className="ss-actions">
                <a className="ss-btn ss-btn-primary" href={toolPath}>{toolNav.label}</a>
              </p>
            ) : null}
          </header>
          <ContentSections content={content} />
          {content.faq?.length && !content.sections.some((section) => section.id === "faq") ? (
            <Section id="faq" title="Questions">
              <Faq items={content.faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
            </Section>
          ) : null}
          {children ?? null}
          <Closing
            id="closing"
            title="Run a free report on a store"
            line="The analyzer reads a store's storefront and returns its report in one pass."
            action={<a className="ss-btn ss-btn-primary" href="/">Analyze a store now</a>}
          />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}

export default LegalDoc;
