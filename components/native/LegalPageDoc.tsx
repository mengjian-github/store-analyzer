import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderCopy } from "./SectionFlow";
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
        {/* The approved copy: every section of content/<page>.json, in its order. */}
        {content.sections?.map((s) => (
          <section key={s.id} id={s.id} className="sa-doc-section">
            <h2>{s.title}</h2>
            <p>{renderCopy(s.body)}</p>
            {s.items?.length ? (
              <dl className="sa-doc-items">
                {s.items.map((it, i) => (
                  <div key={i}>
                    <dt>{it.title}</dt>
                    <dd>{renderCopy(it.body)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {s.steps?.length ? (
              <ol className="sa-doc-steps">
                {s.steps.map((step, i) => (
                  <li key={i}>{renderCopy(step)}</li>
                ))}
              </ol>
            ) : null}
          </section>
        ))}
        {children}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
