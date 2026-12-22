import { Section, Faq } from "@/components/Layout";
import { LegalDoc } from "./LegalPageDoc";
import type { PageProps } from "./page-props";

/** Shipping and returns for a digital report: its sections, then its own FAQ. */
export default function ShippingReturnsPage({ route, content, config }: PageProps) {
  return (
    <LegalDoc route={route} content={content} config={config}>
      {content.faq?.length ? (
        <Section id="faq">
          <Faq items={content.faq} />
        </Section>
      ) : null}
    </LegalDoc>
  );
}
