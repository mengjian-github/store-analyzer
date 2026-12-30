// /shopify-theme-detector/ — Shopify Theme Detector: which theme a store runs.

import { HeroTool, Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { EvidenceTool } from "./EvidenceTool";
import { ContentSections, ToolClosing } from "./SectionFlow";
import type { PageProps } from "./page-props";

export default function ShopifyThemeDetectorPage({ route, content, config }: PageProps) {
  const t = uiStringsFor(config.language);
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        {/* Heading anchor: #theme-tool-head; the tool panel keeps #theme-tool. */}
        <HeroTool id="theme-tool" title={content.h1} intro={content.heroText}>
          {/* `#theme-tool` stays on the heading area above; the panel gets its own id. */}
          <EvidenceTool variant="theme" t={t} id="theme-tool-panel" />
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
          href="#theme-tool"
          title="Detect another store's theme"
          line="The detector reads the theme JSON in the store's own markup and shows the evidence for its answer."
          action={t.runLabel}
        />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
