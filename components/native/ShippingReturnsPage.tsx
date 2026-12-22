import { LegalDoc } from "./LegalPageDoc";
import type { PageProps } from "./page-props";

/** Shipping and returns for a digital report: its own copy and FAQ, on the shared shell. */
export default function ShippingReturnsPage(props: PageProps) {
  return <LegalDoc {...props} />;
}
