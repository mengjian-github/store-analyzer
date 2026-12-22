import { LegalDoc } from "./LegalPageDoc";
import type { PageProps } from "./page-props";

export default function PrivacyPage(props: PageProps) {
  return <LegalDoc {...props} />;
}
