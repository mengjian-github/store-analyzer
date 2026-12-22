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
          <p className="sa-doc-lede">{renderCopy(content.heroText)}</p>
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
