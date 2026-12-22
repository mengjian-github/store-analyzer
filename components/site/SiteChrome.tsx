// The site's header and footer. Every top-level page is reachable from here.
// The chrome contract: SiteHeader/SiteFooter signatures, config.nav with
// aria-current, config.brandLogo, config.footerGroups, named links and buttons.

import Link from "next/link";
import { Brand, Header as KitHeader, Footer as KitFooter } from "@/components/Layout";
import { AccountArea } from "@/components/AccountArea";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig, Route } from "@/lib/site-config";

type ChromeProps = { config: SiteConfig; route?: Route };

/** The bar: brand left, links grouped close together, the account and the run action at the right. */
export function SiteHeader({ config, route }: ChromeProps) {
  const t = uiStringsFor(config.language);
  const current = (path: string) => (route?.path === path ? "page" : undefined);
  const links = config.nav.map((item) => (
    <Link key={item.href} href={item.href} aria-current={current(item.href)}>
      {item.label}
    </Link>
  ));
  return (
    <KitHeader
      brand={<Brand name={config.brandName} logo={config.brandLogo} href="/" />}
      links={links}
      actions={
        <>
          <Link className="ss-secondary ss-header-cta" href="/" data-shipsite-cta data-shipsite-moment="page">
            {t.headerRun}
          </Link>
          <AccountArea />
        </>
      }
      menuLabel={t.menu}
    />
  );
}

/** The footer: the tool's siblings, the company pages, the legal pages, smallprint. */
export function SiteFooter({ config }: ChromeProps) {
  const t = uiStringsFor(config.language);
  const groups = (config.footerGroups ?? []).map((group) => ({
    ...group,
    links: group.links ?? [],
  }));
  return (
    <KitFooter
      smallprint={
        <span className="ss-smallprint">
          {config.footerNote ? <span>{config.footerNote} </span> : null}
          {t.footerIndependent}
        </span>
      }
    >
      {groups.map((group) => (
        <nav key={group.title} className="ss-footer-col" aria-label={group.title}>
          <h2>{group.title}</h2>
          {group.links.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
      ))}
    </KitFooter>
  );
}
