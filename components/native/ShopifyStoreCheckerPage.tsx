// /shopify-store-checker/ — Shopify Store Checker: the observable checklist.

import { HeroTool, Section } from "@/components/Layout";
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
        {/* Heading anchor: #checker-tool-head; the tool panel keeps #checker-tool. */}
        <HeroTool id="checker-tool" title={content.h1} intro={content.heroText}>
          {/* `#checker-tool` stays on the heading area above; the panel gets its own id. */}
          <EvidenceTool variant="checklist" t={t} id="checker-tool-panel" />
        </HeroTool>
        <ContentSections content={content} />
        <Section id="check-problems" title="When a check fails">
          <p>
            Refused address, robots.txt disallow or an Unknown row? The{" "}
            <a href="/problems/" data-prose-link="">problems and recovery guide</a>{" "}
            explains each outcome and the next step.
          </p>
        </Section>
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
