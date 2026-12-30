import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import ShippingReturnsPage from "./ShippingReturnsPage";
import ShopifyAppDetectorPage from "./ShopifyAppDetectorPage";
import ShopifyStoreCheckerPage from "./ShopifyStoreCheckerPage";
import ShopifyThemeDetectorPage from "./ShopifyThemeDetectorPage";
import TermsPage from "./TermsPage";
import MethodologyPage from "./MethodologyPage";
import ProblemsPage from "./ProblemsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/shipping-returns/": ShippingReturnsPage,
  "/shopify-app-detector/": ShopifyAppDetectorPage,
  "/shopify-store-checker/": ShopifyStoreCheckerPage,
  "/shopify-theme-detector/": ShopifyThemeDetectorPage,
  "/terms/": TermsPage,
  "/methodology/": MethodologyPage,
  "/problems/": ProblemsPage,
};

