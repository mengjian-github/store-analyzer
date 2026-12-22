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
        <HeroTool id="analyzer" title={content.h1} intro={content.heroText}>
          <EvidenceTool variant="report" t={t} id="analyzer" />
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
