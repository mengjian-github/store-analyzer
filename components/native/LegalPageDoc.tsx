import { Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { ContentSections } from "./SectionFlow";
import type { PageContent } from "@/lib/content";
import type { SiteConfig, Route } from "@/lib/site-config";

/** The reading-column shell the legal pages share; each page composes its own main. */
export function LegalDoc({
  route,
  content,
  config,
  children,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
  children?: React.ReactNode;
}) {
  const updated = (content as { lastCheckedAt?: string }).lastCheckedAt;
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="sa-page sa-page-narrow">
        <header className="sa-doc-head">
          <h1>{content.h1}</h1>
          <p className="sa-doc-lede">{content.heroText}</p>
          {updated ? (
            <p className="sa-doc-updated">
              Last updated <time dateTime={updated}>{updated.slice(0, 10)}</time>
            </p>
          ) : null}
        </header>
        <ContentSections content={content} />
        {children}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
