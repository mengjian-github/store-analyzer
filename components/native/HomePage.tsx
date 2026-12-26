// / — Store Analyzer: the free store evidence report. First screen: the tool.

import { HeroTool } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { EvidenceTool } from "./EvidenceTool";
import { ContentSections, ToolClosing } from "./SectionFlow";
import type { PageProps } from "./page-props";

export default function HomePage({ route, content, config }: PageProps) {
  const t = uiStringsFor(config.language);
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        {/* The heading area is its own anchor (#analyzer-head); the tool panel
            inside keeps #analyzer as the one unique target of the nav link. */}
        {/* The heading area owns `#analyzer` (the anchor visitors and the nav
            jump to, pointing at the real tool's h1); the tool panel inside
            keeps its own unique id so nothing on the page is duplicated. */}
        <HeroTool id="analyzer" title={content.h1} intro={content.heroText}>
          <EvidenceTool variant="report" t={t} id="analyzer-panel" />
        </HeroTool>
        <ContentSections content={content} />
        <ToolClosing
          href="#analyzer"
          title="Read your store"
          line="Every run reads the store's public pages and shows what each row is built on."
          action={t.runLabel}
        />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
