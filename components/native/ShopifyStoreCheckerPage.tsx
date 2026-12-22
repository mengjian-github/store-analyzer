// /shopify-store-checker/ — Shopify Store Checker: the observable checklist.

import { HeroTool } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { EvidenceTool } from "./EvidenceTool";
import { ContentSections, ToolClosing } from "./SectionFlow";
import type { PageProps } from "./page-props";

export default function ShopifyStoreCheckerPage({ route, content, config }: PageProps) {
  const t = uiStringsFor(config.language);
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <HeroTool id="checker-tool" title={content.h1} intro={content.heroText}>
          <EvidenceTool variant="checklist" t={t} id="checker-tool" />
        </HeroTool>
        <ContentSections content={content} />
        <ToolClosing
          href="#checker-tool"
          title="Check a store against the checklist"
          line="Each check is judged on what the store's own markup shows, labeled Observed, Likely or Unknown."
          action={t.runLabel}
        />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
