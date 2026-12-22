import { LegalDoc } from "./LegalPageDoc";
import type { PageProps } from "./page-props";

export default function CookiesPage(props: PageProps) {
  return <LegalDoc {...props} />;
}
