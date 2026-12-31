// The store-evidence engine, shared by the four Store Analyzer tools.
// Plain JS (no imports) so the Worker can run the same file the browser runs:
// worker.mjs imports it for URL analysis; the tool components import it for
// paste / local-file / sample input. One engine, one set of labels.
//
// Input: pages = [{ url, status?, html }] (the fetched storefront markup).
// Output: { checkedAt, sourceUrl, pagesChecked, note?, rows[] } where each row
// is { area, label, finding, confidence, evidence[] {snippet, sourceUrl},
// sourceUrl, lastCheckedAt } — confidence is "observed" | "likely" | "unknown".

const MAX_SNIPPET = 160;

/** Confidence order, for the coverage row. */
const ORDER = ["observed", "likely", "unknown"];

function clean(text) {
  return String(text ?? "").replace(/\s+/g, " ").trim();
}

/** The snippet around a match, trimmed to one readable line. */
function snippet(html, index, span = 70) {
  const start = Math.max(0, index - span);
  const end = Math.min(html.length, index + span + 60);
  return clean(html.slice(start, end)) || clean(html.slice(0, MAX_SNIPPET));
}

/**
 * Every match of `pattern` becomes one evidence entry. `label` names the
 * signal for the report's evidence list; `source` is the page URL it came from.
 */
function collect(html, pattern, label, source, flags = "i", limit = 4) {
  const out = [];
  try {
    const re = new RegExp(pattern, flags.includes("g") ? flags : flags + "g");
    let match;
    while ((match = re.exec(html)) && out.length < limit) {
      out.push({ signal: label, snippet: snippet(html, match.index), sourceUrl: source });
      if (re.lastIndex === match.index) re.lastIndex += 1;
    }
  } catch { /* a bad pattern never breaks a row */ }
  return out;
}

// A saved page can carry a theme declaration even without inline scripts.
function themeMeta(html, source) {
  const head = html.slice(0, 131072).split(/<\/head\s*>|<body\b/i, 1)[0];
  const tags = /<!--[\s\S]*?(?:-->|$)|<(script|style|textarea|title)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)|<meta\s[^>]{1,4096}>/gi;
  for (const tag of head.matchAll(tags)) {
    if (!/^<meta\s/i.test(tag[0])) continue;
    const attrs = new Map();
    for (const attr of tag[0].matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+))/g)) {
      attrs.set(attr[1].toLowerCase(), attr[2] ?? attr[3] ?? attr[4]);
    }
    if (attrs.get("name")?.toLowerCase() !== "shopify.theme") continue;
    try {
      const json = JSON.parse((attrs.get("content") ?? "").replace(/&(?:quot|#34|#x22);/gi, '"').replace(/&amp;/gi, "&"));
      if (typeof json?.name !== "string" || !json.name.trim() || json.name.length > 160) continue;
      return { json: { name: json.name.trim() }, evidence: [
        { signal: "Shopify.theme meta", snippet: snippet(html, tag.index), sourceUrl: source },
      ] };
    } catch { /* Malformed metadata is not evidence. */ }
  }
  return null;
}

// A storefront may set the whole Shopify object in one script. Accept only
// a standalone data literal. Never run scripts or infer a name from an asset URL.
function bootstrapTheme(html, source) {
  const head = html.slice(0, 131072).split(/<\/head\s*>|<body\b/i, 1)[0];
  const tags = /<!--[\s\S]*?(?:-->|$)|<(script|style|title|textarea|template)\b([^>]*)>([\s\S]*?)(?:<\/\1\s*>|$)/gi;
  for (const tag of head.matchAll(tags)) {
    if (tag[1]?.toLowerCase() !== "script" || !/<\/script\s*>$/i.test(tag[0])) continue;
    if (!/^\s*(?:type\s*=\s*["'](?:text|application)\/javascript["']\s*)?$/i.test(tag[2])) continue;
    const body = tag[3].trim();
    if (body.length > 8192) continue;
    const declaration = /^window\.Shopify\s*=\s*(\{[\s\S]*\})\s*;?$/.exec(body);
    if (!declaration) continue;
    // Quote bare property names only outside strings. Any other JS syntax
    // must still fail JSON parsing.
    const literal = declaration[1].replace(/"(?:[^"\\]|\\.)*"|([,{]\s*)([a-zA-Z_$][\w$]*)(?=\s*:)/g,
      (token, prefix, key) => key ? prefix + '"' + key + '"' : token);
    try {
      const theme = JSON.parse(literal)?.theme;
      const name = typeof theme?.name === "string" ? theme.name.trim() : "";
      if (!name || name.length > 160) continue;
      const rawVersion = theme.schema_version ?? theme.version;
      const version = typeof rawVersion === "string" && rawVersion.length <= 64 ? rawVersion.trim() : "";
      return { json: { name, version }, evidence: [
        { signal: "window.Shopify bootstrap theme", snippet: snippet(html, tag.index + tag[0].indexOf(body)), sourceUrl: source },
      ] };
    } catch { /* Ignore incomplete or non-data scripts. */ }
  }
  return null;
}

/** Parse the inline Shopify.theme JSON a storefront sets on every page. */
function shopifyThemeJson(html, source) {
  const match = html.match(/Shopify\.theme\s*=\s*(\{[\s\S]{0,600}?\})\s*;/);
  if (!match) return themeMeta(html, source) ?? bootstrapTheme(html, source);
  try {
    const json = JSON.parse(match[1].replace(/,\s*}$/, "}"));
    const evidence = [{ signal: "window.Shopify.theme", snippet: snippet(html, match.index), sourceUrl: source }];
    return { json, evidence };
  } catch {
    return { json: null, evidence: [{ signal: "window.Shopify.theme (unparsed)", snippet: snippet(html, match.index), sourceUrl: source }] };
  }
}

/** Known theme_store_id values for themes on the Shopify Theme Store. */
const THEME_STORE = { 1429: "Dawn" };

/** App signatures: a CDN path, script src or meta that names a known app. */
const APP_SIGNATURES = [
  ["Klaviyo", /klaviyo/i], ["Judge.me", /judge\.?me|judgeme/i], ["Yotpo", /yotpo/i],
  ["Stamped.io", /stamped\.?io/i], ["Loox", /\bloox\b/i], ["Okendo", /okendo/i],
  ["Gorgias", /gorgias/i], ["Zendesk", /zendesk/i], ["Tidio", /tidio/i],
  ["Klarna", /klarna/i], ["Afterpay", /afterpay/i], ["Affirm", /affirm\.com/i],
  ["Clearpay", /clearpay/i], ["Zip Pay", /zip(?:pay|money)/i], ["Sezzle", /sezzle/i],
  ["Recharge", /rechargepayments|recharge-?spa/i], ["Rebuy", /\brebuy\b|rebuyengine/i],
  ["Smile.io", /smile\.io/i], ["ReferralCandy", /referralcandy/i], ["Rivo", /\brivo\b/i],
  ["Grind (Instagram feed)", /instagram-?feed/i], ["Bold", /\bboldcloud|boldapps/i],
  ["BestSearch (Order Printer)", /order-?printer/i], ["Rewind", /\brewind\b/i],
  ["Privy", /privy/i], ["Justuno", /justuno/i], ["Omnisend", /omnisend/i],
  ["Mailchimp", /mailchimp|chimpstatic/i], ["Google Analytics 4", /googletagmanager|gtag\/js/i],
  ["Meta Pixel", /connect\.facebook\.net/i], ["TikTok Pixel", /analytics\.tiktok\.com/i],
  ["Pinterest Tag", /ct\.pinterest\.com/i], ["Hotjar", /hotjar/i],
  ["Lucky Orange", /luckyorange/i], ["Vitals", /\bvitals\.?app|getvitals/i],
  ["EComposer", /ecomposer/i], ["GemPages", /gempages/i], ["PageFly", /pagefly/i],
];

function appRows(pages, sourceUrl, checkedAt) {
  const matches = new Map();
  const other = [];
  for (const { html, url } of pages) {
    for (const [name, pattern] of APP_SIGNATURES) {
      const at = html.search(pattern);
      if (at < 0) continue;
      if (!matches.has(name)) matches.set(name, []);
      const evidence = matches.get(name);
      if (evidence.length < 8) evidence.push({ signal: name, snippet: snippet(html, at), sourceUrl: url });
    }
    other.push(...collect(html, /(?:src|href)=["'][^"']*\/(?:apps|extensions)\/[^"']{2,80}["']/, "App asset link", url, "i", 6));
  }
  // Unique areas keep comparison keys stable when another signal disappears.
  const rows = Array.from(matches, ([name, evidence]) => row(
    "app:" + name, "App: " + name, name + " appears in the public markup.",
    "observed", evidence, evidence[0].sourceUrl, checkedAt,
  ));
  if (other.length) rows.push(row("apps", "App assets", "App asset links alone do not establish an installation.",
    "likely", other.slice(0, 6), other[0].sourceUrl, checkedAt));
  if (!rows.length) rows.push(row("apps", "Apps", "No recognizable app scripts, embeds or assets appeared in the public markup.",
    "unknown", [], sourceUrl, checkedAt));
  return rows;
}

// Show a published offer only when its own amount and currency are both explicit.
// Theme JSON can use minor units. Do not treat it as a storefront price.
function productOffers(pages) {
  const offersFound = [];
  for (const { html, url } of pages) {
    for (const m of html.matchAll(/<script\b[^>]{0,512}\stype\s*=\s*["']application\/ld\+json["'][^>]{0,512}>([^<]{1,65536})<\/script\s*>/gi)) {
      let product;
      try { product = JSON.parse(m[1]); } catch { continue; }
      if (product?.["@type"] !== "Product") continue;
      const offers = Array.isArray(product.offers) ? product.offers : [product.offers];
      for (const offer of offers) {
        const currency = offer?.priceCurrency;
        const amount = offer?.price;
        if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency) ||
            !["string", "number"].includes(typeof amount) || !/^\d{1,10}(?:\.\d{1,4})?$/.test(String(amount))) continue;
        const digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().minimumFractionDigits;
        const text = Number(amount).toFixed(Math.max(digits, String(amount).split(".")[1]?.length || 0));
        offersFound.push({ signal: "Product offer", sourceUrl: url, snippet: text + " " + currency });
        if (offersFound.length === 3) return offersFound;
      }
    }
  }
  return offersFound;
}

function detectPrices(html, source) {
  const evidence = [];
  for (const item of collect(html, /"(?:price|price_min|price_max|compare_at_price)"\s*:\s*"?[\d.]+/, "Product price field", source, "", 3)) evidence.push(item);
  for (const item of collect(html, /itemprop=["']price["']|class=["'][^"']*\bprice\b[^"']*["'][^>]*>\s*[$€£]/, "Price in markup", source, "i", 3)) evidence.push(item);
  for (const item of collect(html, /content_for_header|"money_format"|\bmoney[_-]?format\b/, "Money format setting", source, "i", 1)) evidence.push(item);
  return evidence;
}

function detectCurrency(html, source) {
  const evidence = [];
  for (const item of collect(html, /Shopify\.currency\s*=\s*\{[^}]{0,80}\}/, "window.Shopify.currency", source, "", 1)) evidence.push(item);
  for (const item of collect(html, /(?:priceCurrency|currency)[\"']?\s*[:=]\s*[\"'](USD|EUR|GBP|CAD|AUD|NZD|JPY|CHF|SEK|NOK|DKK|MXN|BRL|INR|SGD|HKD|PLN|CZK|ILS)[\"']/, "Currency code", source, "", 2)) evidence.push(item);
  for (const item of collect(html, /[$€£¥]\s?\d/, "Currency symbol in prices", source, "", 2)) evidence.push(item);
  return evidence;
}

/** A row is observed only on direct markup evidence; otherwise likely or unknown. */
function row(area, label, finding, confidence, evidence, sourceUrl, checkedAt) {
  return {
    area, label, finding,
    confidence: ORDER.includes(confidence) ? confidence : "unknown",
    evidence, sourceUrl, lastCheckedAt: checkedAt,
  };
}

function isHtmlLike(text) {
  return /<\w+[\s>]/.test(String(text ?? "").slice(0, 4000));
}

export const ROW_AREAS = ["platform", "theme", "apps", "prices", "currency", "coverage"];

/** Which rows each tool shows. */
export function rowsForVariant(variant) {
  switch (variant) {
    case "theme": return ["platform", "theme", "apps"];
    case "apps": return ["platform", "apps", "prices", "currency"];
    case "checklist": case "report": default: return ROW_AREAS;
  }
}

/**
 * The engine. `pages` is the fetched markup, one entry per page checked.
 */
export function analyzePages(pages, { variant = "report" } = {}) {
  const checkedAt = new Date().toISOString();
  const usable = (pages ?? []).filter((page) => page && typeof page.html === "string");
  const htmlPages = usable.filter((page) => isHtmlLike(page.html));
  const sourceUrl = usable[0]?.url ?? "";
  const requested = rowsForVariant(variant);
  const areas = {};
  const note = usable.length && !htmlPages.length
    ? "The file or page did not contain HTML markup, so no finding could be read from it."
    : undefined;

  // --- Platform ---
  {
    const evidence = [];
    for (const page of htmlPages) {
      evidence.push(...collect(page.html, /cdn\.shopify\.com|cdn\.shopify\.cn|\/cdn\/shop\/|\.myshopify\.com/, "Shopify CDN asset", page.url, "i", 3));
      evidence.push(...collect(page.html, /Shopify\.theme\s*=|window\.Shopify\b/, "window.Shopify bootstrap", page.url, "", 2));
      evidence.push(...collect(page.html, /shopify-digital-wallet|shopify-checkout-api-token|X-Shopify/i, "Shopify meta tag", page.url, "i", 1));
    }
    let confidence = "unknown";
    let finding = "No public evidence that this storefront runs on Shopify was found in its markup.";
    if (evidence.length >= 2 || (evidence.length && evidence[0].signal === "Shopify CDN asset")) {
      confidence = "observed";
      finding = "The page contains Shopify markers. Check the snippets below to see what matched.";
    } else if (evidence.length) {
      confidence = "likely";
      finding = "The page contains one Shopify marker. Check another page for supporting evidence.";
    }
    areas.platform = row("platform", "Platform", finding, confidence, evidence.slice(0, 6), sourceUrl, checkedAt);
  }

  // --- Theme ---
  {
    const evidence = [];
    let name = null, version = null, direct = false;
    for (const page of htmlPages) {
      const themeJson = shopifyThemeJson(page.html, page.url);
      if (themeJson) {
        evidence.push(...themeJson.evidence);
        if (themeJson.json?.name) { name = name ?? String(themeJson.json.name); direct = true; }
        const storeId = Number(themeJson.json?.theme_store_id);
        if (storeId && THEME_STORE[storeId]) { name = THEME_STORE[storeId]; direct = true; }
        const schema = themeJson.json?.schema_version || themeJson.json?.version;
        if (schema) { version = version ?? String(schema); direct = true; }
      }
      const marker = page.html.match(/\b(?:theme|dawn)\b[^\n]{0,60}?(\d+\.\d+\.\d+)/i);
      if (marker) { version = version ?? marker[1]; evidence.push({ signal: "Version marker in theme files", snippet: snippet(page.html, marker.index), sourceUrl: page.url }); }
      for (const item of collect(page.html, /\/(?:themes|theme[_-]?assets|files\/themes)\/[^"'>\s]{2,80}/, "Theme asset path", page.url, "i", 2)) evidence.push(item);
    }
    let confidence = "unknown";
    let finding = "The public markup names no theme.";
    if (name && version) { confidence = direct ? "observed" : "likely"; finding = `Theme: ${name} ${version}.`; }
    else if (name) { confidence = "observed"; finding = `Theme: ${name}. Its public markup carries no version number.`; }
    else if (evidence.length) { confidence = "likely"; finding = "Theme asset paths are visible but the theme name is not stated in the public markup."; }
    if (name) finding = name + (version ? ` ${version}` : "") + (confidence === "likely" ? " (inferred from version markers)" : "");
    areas.theme = row("theme", "Theme", finding, confidence, evidence.slice(0, 6), sourceUrl, checkedAt);
  }

  // Count the app category once for coverage, then expand it in the report and exports.
  const apps = appRows(htmlPages, sourceUrl, checkedAt);
  areas.apps = apps[0];

  // --- Prices ---
  {
    const evidence = [];
    for (const page of htmlPages) evidence.push(...detectPrices(page.html, page.url));
    let confidence = "unknown";
    let finding = "No price data was exposed in the public markup of the pages checked.";
    if (evidence.some((item) => item.signal === "Product price field")) { confidence = "observed"; finding = "Product prices are published in the storefront's structured markup."; }
    else if (evidence.some((item) => item.signal === "Price in markup")) { confidence = "observed"; finding = "Prices are rendered in the page markup (no structured product data found on the pages checked)."; }
    else if (evidence.length) { confidence = "likely"; finding = "Money formatting settings are present but no product price was on the pages checked."; }
    const offers = productOffers(htmlPages);
    const labels = [];
    for (const { html, url } of htmlPages) {
      // Keep currency symbols exactly as printed. A dollar sign alone does not establish USD.
      const markup = html.replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|template|textarea)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, " ");
      for (const match of markup.matchAll(/\sclass=["'][^"']{0,255}\bprice\b[^"']{0,255}["'][^>]{0,255}>\s*([$€£¥]\s?\d[\d.,]{0,19})\s*</gi)) {
        labels.push({ signal: "Price in markup", sourceUrl: url, snippet: match[1] });
        if (labels.length === 3) break;
      }
      if (labels.length === 3) break;
    }
    if (offers.length || labels.length) {
      const facts = [];
      if (offers.length) facts.push("Product offers: " + offers.map(item => item.snippet).join(", "));
      if (labels.length) facts.push("Price labels: " + labels.map(item => item.snippet).join(", "));
      finding = facts.join(". ") + ".";
      confidence = "observed";
    }
    const examples = [...offers, ...labels];
    areas.prices = row("prices", "Prices", finding, confidence, examples.length ? examples : evidence.slice(0, 6), sourceUrl, checkedAt);
  }

  // --- Currency ---
  {
    const evidence = [];
    for (const page of htmlPages) evidence.push(...detectCurrency(page.html, page.url));
    let confidence = "unknown";
    let finding = "The pages checked do not state their currency.";
    const code = evidence.find((item) => item.signal === "Currency code")?.snippet.match(/(USD|EUR|GBP|CAD|AUD|NZD|JPY|CHF|SEK|NOK|DKK|MXN|BRL|INR|SGD|HKD|PLN|CZK|ILS)/);
    if (code) { confidence = "observed"; finding = `Selling currency: ${code[1]}.`; }
    else if (evidence.some((item) => item.signal === "window.Shopify.currency")) { confidence = "observed"; finding = "The storefront publishes its currency setting in its bootstrap code."; }
    else if (evidence.length) { confidence = "likely"; finding = "A currency symbol appears in prices but no currency code is stated."; }
    areas.currency = row("currency", "Currency", finding, confidence, evidence.slice(0, 6), sourceUrl, checkedAt);
  }

  // --- Coverage (aggregate) ---
  const counted = ["platform", "theme", "apps", "prices", "currency"];
  const observed = counted.filter((key) => areas[key].confidence === "observed").length;
  const likely = counted.filter((key) => areas[key].confidence === "likely").length;
  const unknownCount = counted.length - observed - likely;
  const pagesChecked = htmlPages.length;
  areas.coverage = row(
    "coverage", "Coverage",
    pagesChecked
      ? `${pagesChecked} page${pagesChecked === 1 ? "" : "s"} of markup read. ${observed} area${observed === 1 ? "" : "s"} observed, ${likely} likely, ${unknownCount} unknown.`
      : "No readable markup was provided, so nothing could be checked.",
    "unknown", [], sourceUrl, checkedAt,
  );

  const rows = requested.flatMap((key) => key === "apps" ? apps : [areas[key]]);
  return { checkedAt, sourceUrl, pagesChecked, note, rows };
}

/** The report as CSV: one row per finding. */
export function reportToCsv(report) {
  const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const lines = ["Area,Finding,Confidence,Evidence (signal | snippet | source),Last checked"];
  for (const item of report.rows) {
    lines.push([item.label, item.finding, item.confidence,
      item.evidence.map((entry) => `${entry.signal} | ${entry.snippet} | ${entry.sourceUrl}`).join(" ;; "),
      item.lastCheckedAt].map(escape).join(","));
  }
  return lines.join("\n");
}

/** One row's JSON, as the export writes it. */
export function reportToJson(report) {
  return JSON.stringify({
    sourceUrl: report.sourceUrl, checkedAt: report.checkedAt, pagesChecked: report.pagesChecked,
    note: report.note, rows: report.rows,
  }, null, 2);
}
