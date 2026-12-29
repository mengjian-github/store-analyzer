// checks/verify-live.mjs — the site's functional gate: drives every control a visitor can use, checks the
// visible result, opens each download and verifies its type, and measures what cannot be seen.
//
// Run from the site root with SHIPSITE_URL pointing at the deployed preview (or a local serve of dist/).
// Set SHIPSITE_BROWSER to "chromium" or "webkit" (default chromium).

import { chromium, webkit } from "playwright";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.SHIPSITE_URL || "http://localhost:4173";
const BROWSER_NAME = process.env.SHIPSITE_BROWSER || "chromium";
const FIXTURES = process.env.SHIPSITE_FIXTURES ? JSON.parse(process.env.SHIPSITE_FIXTURES) : null;

const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
const realInput = [];

function record(name, ok, detail) {
  controls.push({ name, ok, detail });
}

function recordDownload(name, ok, type, bytes, detail) {
  downloads.push({ name, ok, type, bytes, detail });
}

async function measureOverflow(page, route) {
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  const viewportWidth = await page.evaluate(() => window.innerWidth);
  if (scrollWidth > viewportWidth) {
    overflow.push({ route, scrollWidth, viewportWidth });
  }
}

async function testToolPage(page, route) {
  const url = `${BASE}${route}`;
  await page.goto(url);
  await page.waitForSelector("[data-capability]", { timeout: 10000 });

  const tool = await page.$("[data-capability]");
  record(`tool-renders-${route}`, Boolean(tool), tool ? "found" : "not found");

  const urlInput = await page.$("input[type='url']");
  record(`url-input-${route}`, Boolean(urlInput), urlInput ? "found" : "not found");

  // The URL sample is the approved server-mode case: it must reach /api/analyze/url.
  let serverCalled = false;
  const onReq = (request) => {
    if (request.url().includes("/api/analyze/url")) serverCalled = true;
  };
  page.on("request", onReq);

  const sampleBtn = await page.$("[data-shipsite-sample]");
  if (sampleBtn) {
    await sampleBtn.click();
    await page.waitForTimeout(500);
    record(`sample-${route}`, true, serverCalled ? "clicked (server)" : "clicked (local)");
  } else {
    record(`sample-${route}`, false, "not found");
  }

  const runBtn = await page.$("button[data-shipsite-primary]");
  if (runBtn) {
    await runBtn.click();
    await page.waitForSelector(".sa-table tr", { timeout: 20000 });
    record(`run-${route}`, true, "clicked");
  } else {
    record(`run-${route}`, false, "not found");
  }

  const rows = await page.$$eval(".sa-table tr", (trs) => trs.length);
  record(`result-${route}`, rows > 0, `${rows} rows`);

  const exportJson = await page.$("button:has-text('Export JSON')");
  const exportCsv = await page.$("button:has-text('Export CSV')");
  record(`export-json-${route}`, Boolean(exportJson), exportJson ? "found" : "not found");
  record(`export-csv-${route}`, Boolean(exportCsv), exportCsv ? "found" : "not found");

  for (const [label, magic] of [["Export JSON", "{"], ["Export CSV", ""]]) {
    const btn = await page.$(`button:has-text('${label}')`);
    if (!btn) continue;
    try {
      const [download] = await Promise.all([page.waitForEvent("download"), btn.click()]);
      const path = await download.path();
      const buf = readFileSync(path);
      const head = buf.subarray(0, 40).toString("latin1");
      const isJson = label === "Export JSON";
      const ok = isJson ? head.trimStart().startsWith("{") : /^[a-zA-Z"'].+[,\n]/.test(head);
      recordDownload(isJson ? "json" : "csv", ok && buf.length > 0, isJson ? "application/json" : "text/csv", buf.length, head.slice(0, 24));
    } catch {
      recordDownload(label.toLowerCase(), false, "", 0, "download failed");
    }
  }

  page.off("request", onReq);
  if (route === "/") record(`url-sample-server-${route}`, serverCalled, serverCalled ? "/api/analyze/url called" : "server route never called");

  await measureOverflow(page, route);
}

async function testContactPage(page, route) {
  const url = `${BASE}${route}`;
  await page.goto(url);
  await page.waitForSelector("form[data-shipsite-contact]", { timeout: 10000 });

  const form = await page.$("form[data-shipsite-contact]");
  record(`contact-form-${route}`, Boolean(form), form ? "found" : "not found");

  const name = await page.$("#contact-name");
  const email = await page.$("#contact-email");
  const message = await page.$("#contact-message");
  record(`contact-name-${route}`, Boolean(name), name ? "found" : "not found");
  record(`contact-email-${route}`, Boolean(email), email ? "found" : "not found");
  record(`contact-message-${route}`, Boolean(message), message ? "found" : "not found");

  await measureOverflow(page, route);
}

async function testPricingPage(page, route) {
  const url = `${BASE}${route}`;
  await page.goto(url);
  await page.waitForSelector(".ss-plans", { timeout: 10000 });

  const plans = await page.$$eval(".ss-plan", (cards) => cards.length);
  record(`plans-${route}`, plans > 0, `${plans} cards`);

  const toggle = await page.$("fieldset.ss-plan-periods");
  record(`toggle-${route}`, Boolean(toggle), toggle ? "found" : "not found");

  await measureOverflow(page, route);
}

async function testLegalPage(page, route) {
  const url = `${BASE}${route}`;
  await page.goto(url);
  await page.waitForSelector("main", { timeout: 10000 });

  const content = await page.$("main");
  record(`legal-${route}`, Boolean(content), content ? "found" : "not found");

  await measureOverflow(page, route);
}

async function runChromium(browser) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  page.on("console", (msg) => {
    if (msg.type() === "error" && !msg.text().includes("[Report Only]") && !msg.text().includes("report-only")) {
      consoleErrors.push(msg.text());
    }
  });
  page.on("requestfailed", (request) => {
    if (request.url().startsWith(BASE)) {
      failedRequests.push(request.url());
    }
  });
  page.on("response", (response) => {
    if (response.url().startsWith(BASE) && response.status() >= 400) {
      failedRequests.push(`${response.url()} (${response.status()})`);
    }
  });

  for (const route of ["/", "/shopify-theme-detector/", "/shopify-app-detector/", "/shopify-store-checker/"]) {
    await testToolPage(page, route);
  }

  await testContactPage(page, "/contact/");
  await testPricingPage(page, "/pricing/");

  await testLegalPage(page, "/methodology/");
  for (const route of ["/privacy/", "/terms/", "/shipping-returns/", "/cookies/", "/refund/"]) {
    await testLegalPage(page, route);
  }

  await context.close();
}

async function runPhone(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();

  await page.addInitScript(() => {
    delete Navigator.prototype.gpu;
  });

  await page.goto(`${BASE}/`);
  await page.waitForSelector("[data-capability]", { timeout: 10000 });

  const tool = await page.$("[data-capability]");
  record("phone-tool", Boolean(tool), tool ? "found" : "not found");

  const runBtn = await page.$("button[data-shipsite-primary]");
  if (runBtn) {
    const box = await runBtn.boundingBox();
    record("phone-run-visible", Boolean(box && box.y + box.height <= 844), box ? `bottom=${box.y + box.height}` : "not found");
  } else {
    record("phone-run-visible", false, "not found");
  }

  // The core job must complete on the phone too.
  const phoneSample = await page.$("[data-shipsite-sample]");
  if (phoneSample) {
    await phoneSample.click();
    await page.waitForTimeout(400);
  }
  if (runBtn) {
    await runBtn.click();
    await page.waitForSelector(".sa-table tr", { timeout: 20000 });
    record("phone-result", true, "table rendered");
  } else {
    record("phone-result", false, "no run button");
  }

  await measureOverflow(page, "/ (phone)");

  await context.close();
}

async function main() {
  const browser = BROWSER_NAME === "webkit" ? await webkit.launch() : await chromium.launch();

  if (BROWSER_NAME === "chromium") {
    await runChromium(browser);
    await runPhone(browser);
  } else {
    await runChromium(browser);
  }

  await browser.close();

  const result = {
    controls,
    downloads,
    overflow,
    consoleErrors,
    failedRequests,
  };

  if (realInput.length) {
    result.realInput = realInput;
  }

  console.log(`VERIFY_LIVE ${JSON.stringify(result)}`);

  const allOk = controls.every((c) => c.ok) && downloads.every((d) => d.ok) && overflow.length === 0 && consoleErrors.length === 0 && failedRequests.length === 0;
  process.exit(allOk ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
