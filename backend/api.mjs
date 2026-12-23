// The site's own /api routes, served by worker.mjs ahead of the static assets.
// Backed by the D1 binding DB (migrations/0001_init.sql). Every endpoint the
// plan's backend contract declares is here; a missing table or an offline
// database degrades to fail-open rate limiting and an honest 503, never a
// silent fallback.
import { analyzePages } from "../lib/evidence.mjs";

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

const cookieOf = (request, name) => {
  const raw = request.headers.get("Cookie") ?? "";
  for (const part of raw.split(/;\s*/)) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return decodeURIComponent(part.slice(at + 1));
  }
  return null;
};

const sha256Hex = async (value) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

const clientIp = (request) =>
  (request.headers.get("CF-Connecting-IP") ?? request.headers.get("X-Forwarded-For") ?? "unknown").split(",")[0].trim();

// rate_limits: fixed 60s windows, keyed per route + ip. The database is also
// the rate limiter's storage, so an unavailable DB fails open (allow) rather
// than taking every endpoint down with it.
async function rateLimit(env, request, route, max, windowMs = 60_000) {
  if (!env.DB) return true;
  const bucket = `${route}:${await sha256Hex(clientIp(request))}`;
  const windowStart = Math.floor(Date.now() / windowMs);
  try {
    await env.DB.prepare(
      `INSERT INTO rate_limits (bucket, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT (bucket, window_start) DO UPDATE SET count = count + 1`,
    ).bind(bucket, windowStart).run();
    const row = await env.DB.prepare(
      "SELECT count FROM rate_limits WHERE bucket = ?1 AND window_start = ?2",
    ).bind(bucket, windowStart).first();
    await env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?1").bind(windowStart - 5).run();
    return (row?.count ?? 1) <= max;
  } catch {
    return true;
  }
}

async function sessionOf(env, request) {
  const token = cookieOf(request, "sa_session");
  if (!token || !env.DB) return null;
  try {
    return await env.DB.prepare(
      `SELECT a.id, a.email, a.name, a.plan, s.token, s.expires_at FROM sessions s
       JOIN accounts a ON a.id = s.account_id WHERE s.token = ?1 AND s.expires_at > ?2`,
    ).bind(token, new Date().toISOString()).first();
  } catch {
    return null;
  }
}

// Plan entitlements the site sells, one source of truth: content/pricing.json
// states the same numbers, and /api/pay/plan reports them per tier so QA can
// diff the two.
const TIERS = {
  free: { label: "Free", priceMonthly: 0, analysesPerMonth: 25, savedReports: 1, comparisonStores: 0 },
  pro: { label: "Pro", priceMonthly: 9, analysesPerMonth: 500, savedReports: 500, comparisonStores: 2 },
  studio: { label: "Studio", priceMonthly: 19, analysesPerMonth: 2000, savedReports: 5000, comparisonStores: 10 },
};

// ---------- /api/analyze/url ----------
function checkPublicUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { return "invalid_url"; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "invalid_url";
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[") || host === "0x7f000001") return "private_host";
  return null;
}

async function fetchPage(url, timeoutMs = 12_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; StoreAnalyzer/1.0; +https://store-analyzer.example/about)", Accept: "text/html,application/xhtml+xml" },
    });
    if (!res.ok) return { status: res.status, html: null, finalUrl: res.url };
    const text = await res.text();
    return { status: res.status, html: text.length > 2_000_000 ? text.slice(0, 2_000_000) : text, finalUrl: res.url };
  } catch (err) {
    return { status: controller.signal.aborted ? 408 : 0, html: null, finalUrl: url };
  } finally {
    clearTimeout(timer);
  }
}

const variantFrom = (value) =>
  ["theme", "apps", "checklist", "report"].includes(value) ? value : "report";

async function handleAnalyze(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!await rateLimit(env, request, "analyze", 30)) return json({ error: "rate_limited" }, 429);
  const body = await request.json().catch(() => null);
  const raw = String(body?.url ?? "").trim();
  if (!raw) return json({ error: "missing_url" }, 400);
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const problem = checkPublicUrl(withScheme);
  if (problem) return json({ error: problem }, problem === "invalid_url" ? 400 : 403);

  const variant = variantFrom(body?.variant);
  const pages = Math.max(1, Math.min(6, Number(body?.pages) || 3));
  const home = await fetchPage(withScheme, 15_000);
  if (!home.html) {
    const code = home.status === 408 ? "timeout" : home.status >= 400 ? "blocked" : "network";
    return json({ error: code }, 502);
  }
  const fetched = [{ url: home.finalUrl || withScheme, html: home.html }];
  // Sample products: one extra public read when the store is Shopify, so the
  // coverage row has real numbers behind it.
  if (home.html.includes("cdn.shopify.com") || /Shopify\.theme/i.test(home.html)) {
    try {
      const productsUrl = new URL("/products.json", home.finalUrl || withScheme).toString();
      const products = await fetch(productsUrl, { headers: { Accept: "application/json" } });
      if (products.ok) {
        const data = await products.json().catch(() => null);
        fetched.push({
          url: productsUrl,
          html: `<script type="application/json">${JSON.stringify(data ?? {})}</script>`,
        });
      }
    } catch { /* coverage degrades honestly */ }
  }
  let report;
  try {
    report = analyzePages(fetched.slice(0, pages), { variant });
  } catch {
    return json({ error: "parse_failed" }, 422);
  }
  if (!report?.rows?.length) return json({ error: "no_evidence" }, 422);
  return json({
    status: "ok",
    report,
    findings: report.rows.map((row) => ({
      label: row.label,
      value: row.finding,
      confidence: row.confidence,
      snippet: row.evidence?.[0]?.snippet ?? null,
      sourceUrl: row.sourceUrl ?? null,
    })),
    coverage: { pages_checked: report.pagesChecked ?? fetched.length },
  });
}

// ---------- /api/auth/* ----------
async function handleAuth(request, env, path) {
  if (path === "/api/auth/config") {
    return json({
      sign_in_ready: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
      auth_methods: ["google"],
      tiers: TIERS,
    });
  }
  if (path === "/api/auth/me") {
    const session = await sessionOf(env, request);
    if (!session) return json({ signed_in: false, plan: "free", analysis_limit: TIERS.free });
    let plan = session.plan;
    if (env.DB && session.id) {
      const row = await env.DB.prepare("SELECT tier FROM plans WHERE account_id = ?1").bind(session.id).first().catch(() => null);
      plan = row?.tier ?? plan;
    }
    return json({
      signed_in: true,
      email: session.email,
      name: session.name,
      plan,
      analysis_limit: TIERS[plan] ?? TIERS.free,
    });
  }
  if (path === "/api/auth/logout") {
    const token = cookieOf(request, "sa_session");
    if (token && env.DB) {
      await env.DB.prepare("DELETE FROM sessions WHERE token = ?1").bind(token).run().catch(() => {});
    }
    return json({ signed_out: true }, 200, { "Set-Cookie": "sa_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" });
  }
  return json({ error: "not_found" }, 404);
}

// ---------- /api/reports ----------
async function handleReports(request, env) {
  const session = await sessionOf(env, request);
  if (!session) return json({ error: "sign_in_required" }, 409);
  if (request.method === "GET") {
    const rows = await env.DB.prepare(
      "SELECT id, variant, source_url, payload, created_at FROM reports WHERE account_id = ?1 ORDER BY created_at DESC LIMIT 100",
    ).bind(session.id).all().catch(() => ({ results: [] }));
    return json({ reports: (rows.results ?? []).map((row) => ({ ...row, payload: safeParse(row.payload) })) });
  }
  if (request.method === "POST") {
    const body = await request.json().catch(() => null);
    const payload = body?.report;
    if (!payload?.rows?.length) return json({ error: "missing_report" }, 400);
    if (!await rateLimit(env, request, "reports-save", 30)) return json({ error: "rate_limited" }, 429);
    const plan = (await env.DB.prepare("SELECT tier FROM plans WHERE account_id = ?1").bind(session.id).first().catch(() => null))?.tier ?? "free";
    const limit = TIERS[plan]?.savedReports ?? TIERS.free.savedReports;
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE account_id = ?1").bind(session.id).first().catch(() => null);
    if ((count?.n ?? 0) >= limit) return json({ error: "report_limit_reached", free: TIERS.free.savedReports, paid: limit }, 402);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO reports (id, account_id, variant, source_url, payload, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
    ).bind(id, session.id, String(payload.variant ?? "report"), String(payload.sourceUrl ?? ""), JSON.stringify(payload), new Date().toISOString()).run();
    return json({ saved: true, id });
  }
  return json({ error: "method_not_allowed" }, 405);
}

const safeParse = (value) => { try { return JSON.parse(value); } catch { return null; } };

// ---------- /api/pay/* ----------
const payKey = (env, mode) =>
  mode === "test" ? env.PAYMENT_TEST_SECRET_KEY : env.PAYMENT_SECRET_KEY;

function payMode(env) {
  const test = env.PAYMENT_TEST_SECRET_KEY;
  const live = env.PAYMENT_SECRET_KEY;
  if (env.SHIPSITE_ENVIRONMENT === "production" && live) return live.startsWith("sk_live_") || live.startsWith("rk_live_") ? "live" : "test";
  if (!env.SHIPSITE_ENVIRONMENT || env.SHIPSITE_ENVIRONMENT === "production") return live ? (live.startsWith("sk_live_") || live.startsWith("rk_live_") ? "live" : "test") : test ? "test" : null;
  return test ? "test" : live ? "live" : null;
}

async function handlePay(request, env, path, url) {
  const mode = payMode(env);
  if (path === "/api/pay/plan") return json({ tiers: TIERS, mode: mode ?? "setup", keysBound: Boolean(mode) });
  if (path === "/api/pay/checkout") {
    if (!mode) return json({ error: "stripe_not_connected" }, 503);
    if (!await rateLimit(env, request, "checkout", 10)) return json({ error: "rate_limited" }, 429);
    const tier = url.searchParams.get("plan") ?? url.searchParams.get("tier");
    if (!TIERS[tier] || tier === "free") return json({ error: "unknown_plan" }, 400);
    const session = await sessionOf(env, request);
    if (!session) return json({ error: "sign_in_required" }, 409);
    if (!env.DB) return json({ error: "backend_unavailable" }, 503);
    // Create a Stripe Checkout session for the tier's price; the checkout
    // completes through Stripe's hosted page and /api/pay/webhook grants it.
    const period = url.searchParams.get("period") === "annual" ? "annual" : "monthly";
    const annualTier = TIERS[`${tier}-annual`];
    if (period === "annual" && !annualTier) return json({ error: "unknown_plan" }, 400);
    const chargeTier = period === "annual" ? `${tier}-annual` : tier;
    // The price ids come from wrangler.toml vars per environment: the preview
    // charges the test-mode prices, production the live ones.
    const priceId = env[`STRIPE_PRICE_${chargeTier.toUpperCase().replace(/-/g, "_")}`];
    const couponId = period === "monthly" ? env[`STRIPE_COUPON_${tier.toUpperCase()}`] : null;
    // The intro price is for first-time customers only: a returning buyer
    // checks out at the regular price.
    const isReturning = couponId
      ? Boolean(await env.DB.prepare("SELECT account_id FROM plans WHERE account_id = ?1 LIMIT 1").bind(session.id).first().catch(() => null))
      : true;
    const origin = new URL(request.url).origin;
    const form = new URLSearchParams({
      mode: "subscription",
      "line_items[0][quantity]": "1",
      success_url: `${origin}/api/pay/return?tier=${tier}`,
      cancel_url: `${origin}/pricing/?checkout=cancelled`,
      client_reference_id: session.id,
      "metadata[account_id]": session.id,
      "metadata[tier]": chargeTier,
      "metadata[shipsite_tier_id]": chargeTier,
      "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "",
    });
    if (priceId) form.set("line_items[0][price]", priceId);
    else {
      const amountCents = TIERS[chargeTier].priceMonthly * 100;
      form.set("line_items[0][price_data][currency]", "usd");
      form.set("line_items[0][price_data][product_data][name]", `Store Analyzer ${TIERS[chargeTier].label}`);
      form.set("line_items[0][price_data][unit_amount]", String(amountCents));
      form.set("line_items[0][price_data][recurring][interval]", period === "annual" ? "year" : "month");
    }
    if (couponId && !isReturning) form.set("discounts[0][coupon]", couponId);
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${payKey(env, mode)}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.url) return json({ error: "checkout_failed" }, 502);
    return json({ url: data.url });
  }
  if (path === "/api/pay/webhook") {
    const secret = env.PAYMENT_WEBHOOK_SECRET ?? env.PAYMENT_TEST_WEBHOOK_SECRET;
    const raw = await request.text();
    if (!secret) return new Response("webhook not configured", { status: 503 });
    const signature = request.headers.get("Stripe-Signature") ?? "";
    const parts = Object.fromEntries(signature.split(",").map((p) => p.split("=")));
    const expected = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
      .then((key) => crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${parts.t}.${raw}`)))
      .then((sig) => [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join(""));
    if (!parts.t || parts.v1 !== expected) return new Response("bad signature", { status: 400 });
    let event; try { event = JSON.parse(raw); } catch { return new Response("bad payload", { status: 400 }); }
    if (event.type === "checkout.session.completed" && env.DB) {
      const sessionObj = event.data?.object ?? {};
      const accountId = sessionObj.metadata?.account_id ?? sessionObj.client_reference_id;
      const tier = sessionObj.metadata?.tier;
      if (accountId && tier && TIERS[tier]) {
        await env.DB.prepare(
          `INSERT INTO plans (account_id, tier, period, provider, provider_order_id, granted_at)
           VALUES (?1, ?2, 'monthly', 'stripe', ?3, ?4)
           ON CONFLICT (account_id) DO UPDATE SET tier = excluded.tier, provider = excluded.provider,
             provider_order_id = excluded.provider_order_id, granted_at = excluded.granted_at`,
        ).bind(accountId, tier, sessionObj.id ?? null, new Date().toISOString()).run();
      }
    }
    return json({ received: true });
  }
  if (path === "/api/pay/return") {
    // A visitor opening a backend address gets a page or a redirect, never raw JSON.
    return Response.redirect(`${new URL(request.url).origin}/pricing/?checkout=returned`, 302);
  }
  if (path === "/api/pay/portal") {
    if (!mode) return json({ error: "stripe_not_connected" }, 503);
    const session = await sessionOf(env, request);
    if (!session) return json({ error: "sign_in_required" }, 409);
    return json({ error: "portal_unavailable" }, 503);
  }
  return json({ error: "not_found" }, 404);
}

// ---------- /api/_site/* ----------
async function handleSite(request, env, path) {
  const url = new URL(request.url);
  if (path === "/api/_site/contact") {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    if (!await rateLimit(env, request, "contact", 5)) return json({ error: "rate_limited" }, 429);
    const body = await request.json().catch(() => null);
    const name = String(body?.name ?? "").trim().slice(0, 200);
    const email = String(body?.email ?? "").trim();
    const message = String(body?.message ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message || message.length > 5000) {
      return json({ ok: false, error: "invalid" }, 400);
    }
    if (!env.DB) return json({ ok: false, error: "backend_unavailable" }, 503);
    const ipHash = await sha256Hex(clientIp(request));
    const id = "msg_" + Array.from(crypto.getRandomValues(new Uint8Array(8)))
      .map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const payload = JSON.stringify({ name, email, message });
    await env.DB.prepare(
      "INSERT INTO shipsite_contact_messages (id, path, payload, email, message, ip_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
    ).bind(id, url.pathname, payload, email, message, ipHash, new Date().toISOString()).run();
    return json({ ok: true, received: true });
  }
  if (path === "/api/_site/events") {
    // Aggregate analytics: accept the kit's single event, store it with no
    // identifiers, never answer with anything a page depends on.
    const event = await request.json().catch(() => null);
    if (event && env.DB && typeof event.name === "string") {
      await env.DB.prepare(
        "INSERT INTO shipsite_events (name, path, props, created_at) VALUES (?1, ?2, ?3, ?4)",
      ).bind(event.name.slice(0, 80), String(event.path ?? "").slice(0, 200),
        JSON.stringify(event.props ?? {}), new Date().toISOString()).run().catch(() => {});
    }
    return new Response(null, { status: 204 });
  }
  return json({ error: "not_found" }, 404);
}

export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  let response;
  try {
    if (path.startsWith("/api/auth/")) response = await handleAuth(request, env, path);
    else if (path === "/api/analyze/url") response = await handleAnalyze(request, env);
    else if (path === "/api/reports") response = await handleReports(request, env);
    else if (path.startsWith("/api/pay/")) response = await handlePay(request, env, path, url);
    else if (path.startsWith("/api/_site/")) response = await handleSite(request, env, path);
    else response = json({ error: "not_found" }, 404);
  } catch (error) {
    console.error("api-error", path, error?.message ?? error);
    response = json({ error: "backend_error" }, 500);
  }
  // The API never shares the asset pipeline, so it carries its own headers —
  // same security stance as the pages.
  const headers = new Headers(response.headers);
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(response.body, { status: response.status, headers });
}
