import { LegalDoc } from "./LegalPageDoc";
import type { PageProps } from "./page-props";

export default function TermsPage(props: PageProps) {
  return <LegalDoc {...props} />;
}
