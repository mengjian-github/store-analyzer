// The site's header and footer. Every top-level page is reachable from here.
// The chrome contract: SiteHeader/SiteFooter signatures, config.nav with
// aria-current, config.brandLogo, config.footerGroups, named links and buttons.

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand, Header as KitHeader, Footer as KitFooter } from "@/components/Layout";
import { AccountArea } from "@/components/AccountArea";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig, Route } from "@/lib/site-config";

type ChromeProps = { config: SiteConfig; route?: Route; currentPath?: string };

/** The account menu shows the tier's name from the pricing contract; "free" reads as "Free". */
function planNameOf(planId: string): string {
  if (planId === "free") return "Free";
  const id = planId.endsWith("-annual") ? planId.slice(0, -"-annual".length) : planId;
  return id.charAt(0).toUpperCase() + id.slice(1);
}

/** The bar: brand left, links grouped close together, the run action at the right. */
export function SiteHeader({ config, currentPath }: ChromeProps) {
  const pathname = usePathname();
  const pathNow = currentPath ?? pathname ?? "/";
  const t = uiStringsFor(config.language);
  const links = config.nav.map((item) => (
    <Link key={item.href} href={item.href} aria-current={pathNow === item.href ? "page" : undefined}>
      {item.label}
    </Link>
  ));
  return (
    <>
      <a className="ss-skip-link" href="#main">
        {t.skipToContent ?? "Skip to main content"}
      </a>
      <KitHeader
      brand={<Brand name={config.brandName} logo={config.brandLogo} href="/" />}
      links={links}
      actions={
        <>
          <AccountArea planName={planNameOf} />
          <Link className="ss-secondary ss-header-cta" href="/" data-shipsite-cta data-shipsite-moment="page">
            {t.headerRun}
          </Link>
        </>
      }
      menuLabel={t.menu}
    />
    </>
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
