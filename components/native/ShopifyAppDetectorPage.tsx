// /shopify-app-detector/ — Shopify App Detector: which apps a store loads.

import { HeroTool } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { EvidenceTool } from "./EvidenceTool";
import { ContentSections, ToolClosing } from "./SectionFlow";
import type { PageProps } from "./page-props";

export default function ShopifyAppDetectorPage({ route, content, config }: PageProps) {
  const t = uiStringsFor(config.language);
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        {/* Heading anchor: #apps-tool-head; the tool panel keeps #apps-tool. */}
        <HeroTool id="apps-tool" title={content.h1} intro={content.heroText}>
          {/* `#apps-tool` stays on the heading area above; the panel gets its own id. */}
          <EvidenceTool variant="apps" t={t} id="apps-tool-panel" />
        </HeroTool>
        <ContentSections content={content} />
        <ToolClosing
          href="#apps-tool"
          title="Run the next store through the detector"
          line="Every app row names the script, stylesheet or endpoint it was read from."
          action={t.runLabel}
        />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
