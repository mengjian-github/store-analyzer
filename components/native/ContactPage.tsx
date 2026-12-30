import { Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { ContactForm } from "./ContactForm";
import { ContentSections } from "./SectionFlow";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageProps } from "./page-props";

export default function ContactPage({ route, content, config }: PageProps) {
  const t = uiStringsFor(config.language);
  const lastUpdated = route?.lastModified ?? "2026-12-28";
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="sa-page sa-page-narrow">
        <header className="sa-doc-head">
          <h1>{content.h1}</h1>
          <p className="sa-doc-lede">{renderCopy(content.heroText)}</p>
        </header>
        <Section id="contact-form">
          <ContactForm />
        </Section>
        <ContentSections content={content} />
        <p className="ss-caption-note ss-container">
          Last updated <time dateTime={lastUpdated}>{lastUpdated}</time>
        </p>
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
