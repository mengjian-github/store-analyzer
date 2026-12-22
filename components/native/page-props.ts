// The props every native page receives from the registry: the route, its approved
// content, and the site config (the page renders SiteHeader/SiteFooter itself).
import type { Route, SiteConfig } from "../../lib/site-config";
import type { PageContent } from "../../lib/content";

export type PageProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};
