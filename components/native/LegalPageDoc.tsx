import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Header, Section, Faq, Points, Closing } from "@/components/Layout";
import { ContentSections } from "./SectionFlow";
import type { PageProps } from "./page-props";

/**
 * Every document-style page (Privacy, Terms, Cookies, Refund, Shipping and
 * Returns) shares this shell: the site chrome, one h1 naming the page, its
 * approved lead, the frozen sections in order, the FAQ and a closing action
 * back to the tool — the page's own copy, never invented here.
 */
export function LegalDoc({ route, content, config }: PageProps) {
  const updated = content.lastCheckedAt ? new Date(content.lastCheckedAt) : null;
  const toolRoute = config.routes.find((r) => r.tool !== undefined);
  const toolNav = toolRoute ? config.nav.find((n) => n.href === toolRoute.path) : undefined;
  return (
    <>
      <SiteHeader route={route} content={content} config={config} />
      <main className="ss-main" id="main">
        <Header
          title={content.h1}
          lede={content.heroText}
          actions={
            toolRoute ? <a className="ss-btn ss-btn-primary" href={toolRoute.path}>{toolNav?.label ?? "Open the tool"}</a> : undefined
          }
        />
        <div className="ss-container">
          {updated ? (
            <p className="sa-doc-updated">
              Last updated <time dateTime={content.lastCheckedAt as string}>{updated.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</time>
            </p>
          ) : null}
          <ContentSections content={content} />
          {content.faq?.length ? (
            <Section title={content.faqTitle ?? "Questions"} id="faq">
              <Faq items={content.faq} />
            </Section>
          ) : null}
          {content.closing ? <Closing>{content.closing}</Closing> : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}

export default LegalDoc;
