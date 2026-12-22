import { Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { ContactForm } from "./ContactForm";
import { ContentSections } from "./SectionFlow";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageProps } from "./page-props";

export default function ContactPage({ route, content, config }: PageProps) {
  const t = uiStringsFor(config.language);
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="sa-page sa-page-narrow">
        <header className="sa-doc-head">
          <h1>{content.h1}</h1>
          <p className="sa-doc-lede">{content.heroText}</p>
        </header>
        <Section id="contact-form">
          <ContactForm />
        </Section>
        <ContentSections content={content} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
