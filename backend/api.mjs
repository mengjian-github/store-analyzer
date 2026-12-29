// The site's own /api routes, served by worker.mjs ahead of the static assets.
// Backed by the D1 binding DB (migrations/0001_init.sql). Every endpoint the
// plan's backend contract declares is here; a missing table or an offline
// database degrades to fail-open rate limiting and an honest 503, never a
// silent fallback.
import { analyzePages } from "../lib/evidence.mjs";
import { fulfillStripeEvent, fulfillmentResponse } from "../lib/pay-fulfill.mjs";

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

// Current session from the shipsite_sessions table lib/shipsite-auth.mjs
// writes (id, token_hash = SHA-256 hex of the shipsite_session cookie token,
// user_sub, user_email, expires_at ISO). An expired row is signed out.
async function sessionOf(env, request) {
  const token = cookieOf(request, "shipsite_session");
  if (!token || !env.DB) return null;
  try {
    const row = await env.DB.prepare(
      "SELECT * FROM shipsite_sessions WHERE token_hash = ?1 AND expires_at > ?2",
    ).bind(await sha256Hex(token), new Date().toISOString()).first();
    if (!row) return null;
    // Belt and braces: an expired row is signed out even if the store's
    // comparison missed it (and lets the row be cleared on logout).
    if (!row.expires_at || String(row.expires_at) <= new Date().toISOString()) return null;
    return {
      ...row,
      id: row.user_sub,
      email: row.user_email ?? "",
      name: row.user_name ?? row.user_email ?? "",
      plan: "free",
    };
  } catch {
    return null;
  }
}

// Plan entitlements the site sells, one source of truth: content/pricing.json
// states the same numbers, and /api/pay/plan reports them per tier so QA can
// diff the two.
const TIERS = {
  free: { label: "Free", priceMonthly: 0, period: "month", analysesPerMonth: 25, savedReports: 0, comparisonStores: 0, historyMonths: 0 },
  pro: { label: "Pro", priceMonthly: 19, period: "month", analysesPerMonth: 500, savedReports: 100, comparisonStores: 5, historyMonths: 12 },
  "pro-annual": { label: "Pro Annual", priceAnnual: 190, period: "year", analysesPerMonth: 500, savedReports: 100, comparisonStores: 5, historyMonths: 12 },
  studio: { label: "Studio", priceMonthly: 39, period: "month", analysesPerMonth: 2000, savedReports: 500, comparisonStores: 25, historyMonths: 24 },
  "studio-annual": { label: "Studio Annual", priceAnnual: 390, period: "year", analysesPerMonth: 2000, savedReports: 500, comparisonStores: 25, historyMonths: 24 },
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
  if (typeof body?.html === "string" && body.html.length > 0) {
    if (body.html.length > 2_000_000) return json({ error: "too_large" }, 413);
    const variant = variantFrom(body?.variant);
    const sourceLabel = String(body?.sourceUrl ?? "").trim().slice(0, 300) || "pasted page";
    let report;
    try {
      report = analyzePages([{ url: sourceLabel, html: body.html }], { variant });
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
      coverage: { pages_checked: report.pagesChecked ?? 1 },
    });
  }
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
    if (!session) return json({ signedIn: false }, 401);
    let plan = "free";
    if (env.DB && session.id) {
      const row = await env.DB.prepare(
        "SELECT plan_id AS tier FROM user_entitlements WHERE user_sub = ?1 AND status = 'active' ORDER BY granted_at DESC LIMIT 1",
      ).bind(session.id).first().catch(() => null);
      plan = row?.tier ?? plan;
    }
    return json({
      signedIn: true,
      user: { email: session.email, name: session.name, picture: session.user_picture ?? null },
      plan,
      subscription: plan !== "free",
    });
  }
  if (path === "/api/auth/logout") {
    const token = cookieOf(request, "shipsite_session");
    if (token && env.DB) {
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?1")
        .bind(await sha256Hex(token)).run().catch(() => {});
    }
    const wantsJson = String(request.headers.get("Accept") ?? "").includes("application/json")
      || (request.headers.get("x-requested-with") || "").toLowerCase() === "fetch";
    const res = wantsJson
      ? json({ signedIn: false, signed_out: true })
      : new Response(null, { status: 303, headers: { Location: "/" } });
    res.headers.append("Set-Cookie", "shipsite_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
    res.headers.append("Set-Cookie", "shipsite_session_hint=; Path=/; Max-Age=0; SameSite=Lax");
    return res;
  }
  return json({ error: "not_found" }, 404);
}

// ---------- /api/reports ----------
async function handleReports(request, env) {
  const session = await sessionOf(env, request);
  if (!session) {
    // A signed-out visitor who presses buy goes to sign in first, with this
    // checkout as where to return; sign-in turns back on when the owner adds
    // the Google client. Until then the pricing page shows a plain-English
    // notice with the site's own sign-in control.
    if (isBrowserNavigation(request)) {
      const plan = new URL(request.url).searchParams.get("plan") ?? "";
      return redirect(`/pricing/?checkout=signin&plan=${encodeURIComponent(plan)}`);
    }
    return json({ error: "sign_in_required" }, 409);
  }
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

// A same-origin navigation redirect (303, so a GET stays a GET).
const redirect = (location) =>
  new Response(null, { status: 303, headers: { Location: location } });

// A browser navigation (a link a visitor clicks) must never be answered with
// raw JSON: it is redirected to a page of the site. A fetch call keeps the
// JSON contract. The measurement kit sends its own checkout fetch with
// X-Shipsite-Checkout: inline-v1, so that header always wins.
const isBrowserNavigation = (request) =>
  request.headers.get("X-Shipsite-Checkout") === "inline-v1"
    ? false
    : request.headers.get("Sec-Fetch-Mode") === "navigate"
      || String(request.headers.get("Accept") ?? "").includes("text/html");

// ---------- /api/pay/* ----------
const payKey = (env, mode) =>
  mode === "test" ? env.PAYMENT_TEST_SECRET_KEY : env.PAYMENT_SECRET_KEY;

// Every payment object this site issues carries these. A callback or relay
// event that does not name this project's id, or names a different one, is
// acknowledged and ignored: it belongs to some other site on the same
// account. The project id is always this site's own env var, never a value
// read off the event.
const projectOf = (env) => String(env.SHIPSITE_PROJECT_ID ?? "").trim() || null;

function metadataHasProject(obj, project) {
  if (!project) return false;
  const meta = obj?.metadata;
  if (!meta) return false;
  return String(meta.shipsite_project_id ?? "").trim() === project;
}

// The checkout session (or subscription, or payment intent) this event
// belongs to must be one of ours: its metadata names this project, and when
// the parent is a checkout session its metadata names the same project too.
function eventBelongsToProject(event, project) {
  const obj = event?.data?.object;
  if (!obj) return false;
  if (!metadataHasProject(obj, project)) {
    // invoice / subscription / payment_intent events carry the parent
    // checkout session on the invoice's parent metadata.
    const parent = obj.parent?.payment_intent?.checkout_session?.metadata
      ?? obj.parent?.checkout_session?.metadata
      ?? obj.subscription_details?.metadata;
    if (!metadataHasProject(parent, project)) return false;
  }
  return true;
}

// Constant-time hex comparison: a signature check must not leak, byte by
// byte, how much of a guess was right.
function timingSafeEqualHex(a, b) {
  const x = String(a);
  const y = String(b);
  const len = Math.max(x.length, y.length);
  let diff = x.length ^ y.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  }
  return diff === 0;
}

// Verify a Stripe-Signature header over the exact raw body: every v1
// candidate is an HMAC-SHA256 of "<timestamp>.<raw body>", and the
// timestamp has to be inside the freshness window. Verification happens
// before anything on the payload is read; a missing secret fails closed.
async function verifyStripeSignature(header, rawBody, secret, toleranceSeconds = 300) {
  if (!secret) return { ok: false, status: 403, error: "relay_secret_missing" };
  const parts = new Map();
  for (const piece of String(header ?? "").split(",")) {
    const at = piece.indexOf("=");
    if (at < 0) continue;
    const key = piece.slice(0, at).trim();
    const value = piece.slice(at + 1).trim();
    if (value) parts.set(key, [...(parts.get(key) ?? []), value]);
  }
  const timestamps = parts.get("t") ?? [];
  const signatures = parts.get("v1") ?? [];
  if (timestamps.length !== 1 || signatures.length < 1) {
    return { ok: false, status: 400, error: "invalid_signature_header" };
  }
  const t = Number(timestamps[0]);
  if (!Number.isInteger(t)) return { ok: false, status: 400, error: "invalid_signature_header" };
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - t);
  if (ageSeconds > toleranceSeconds) return { ok: false, status: 400, error: "signature_expired" };
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, encoder.encode(`${t}.${rawBody}`));
  const expected = [...new Uint8Array(signed)].map((b) => b.toString(16).padStart(2, "0")).join("");
  for (const candidate of signatures) {
    if (timingSafeEqualHex(candidate, expected)) return { ok: true, t };
  }
  return { ok: false, status: 401, error: "signature_mismatch" };
}

// The host the relay probe must name: the configured site hostname, scheme
// never included, never a value echoed back from the probe itself.
const hostOf = (maybeUrl) => {
  try { return new URL(String(maybeUrl)).hostname.toLowerCase(); } catch { return null; }
};
const relayProject = (env) => projectOf(env);
const relayHost = (env) => hostOf(env.NEXT_PUBLIC_SITE_URL);

// One idempotent, atomic grant (or revoke) keyed by provider, provider order
// and event kind. Both the signed webhook and the signed relay call this, so
// a purchase fulfilled through one path can never be granted a second time
// through the other. A probe never reaches this.
async function applyPaymentEvent(env, event, source) {
  const obj = event?.data?.object ?? {};
  const orderId = typeof obj.id === "string" && obj.id ? obj.id : null;
  const kind = String(event.type ?? "");
  if (!orderId) return { ok: false, ignored: "missing_id" };
  if (!env.DB) return { ok: false, ignored: "backend_unavailable" };

  // Replay: the same provider order + event kind is processed once, however
  // often it arrives, from either path.
  const inserted = await env.DB.prepare(
    "INSERT INTO shipsite_payment_events (provider, order_id, kind, created_at) VALUES ('stripe', ?1, ?2, ?3) ON CONFLICT DO NOTHING",
  ).bind(orderId, kind, new Date().toISOString()).run().catch(() => null);
  if (!inserted || (inserted.meta?.changes ?? 0) === 0) return { ok: true, deduped: true };

  // Project stamp: an event whose objects do not name this project belongs to
  // another site on the same account — acknowledge, no side effects.
  if (!eventBelongsToProject(event, projectOf(env))) return { ok: true, ignored: "project_mismatch" };

  // Live mode: when this environment charges with live keys, a test-mode
  // event never grants anything.
  if (event.livemode === false && payMode(env) === "live") return { ok: true, ignored: "test_event_in_live" };

  const meta = obj.metadata
    ?? obj.subscription_details?.metadata
    ?? obj.parent?.payment_intent?.checkout_session?.metadata
    ?? obj.parent?.checkout_session?.metadata
    ?? {};
  const accountId = meta.account_id ?? obj.client_reference_id ?? null;
  const tier = meta.tier ?? null;
  const period = meta.period ?? TIERS[tier]?.period ?? "monthly";
  if (kind === "charge.refunded" || kind === "refund.updated") {
    // Refund: revoke by refund id, deduplicated per refund.
    const refundId = obj.refunds?.data?.[0]?.id ?? obj.refund?.id ?? orderId;
    const refundSeen = await env.DB.prepare(
      "INSERT INTO shipsite_payment_events (provider, order_id, kind, created_at) VALUES ('stripe', ?1, 'refund', ?2) ON CONFLICT DO NOTHING",
    ).bind(refundId, new Date().toISOString()).run().catch(() => null);
    if (!refundSeen || (refundSeen.meta?.changes ?? 0) === 0) return { ok: true, deduped: true };
    if (accountId) await env.DB.prepare("DELETE FROM plans WHERE account_id = ?1").bind(accountId).run();
    await env.DB.prepare("UPDATE orders SET status = 'refunded' WHERE provider = 'stripe' AND provider_order_id IN (?1, ?2)")
      .bind(orderId, obj.payment_intent ?? "").run();
    return { ok: true, action: "refunded", refundId };
  }
  if (kind === "customer.subscription.deleted") {
    if (accountId) await env.DB.prepare("DELETE FROM plans WHERE account_id = ?1").bind(accountId).run();
    await env.DB.prepare("UPDATE orders SET status = 'cancelled' WHERE provider = 'stripe' AND provider_order_id = ?1").bind(orderId).run();
    return { ok: true, action: "cancelled" };
  }
  // A grant needs a durable order, a purchaser, a plan, and a currency and
  // amount that match what the checkout recorded.
  const paid = obj.amount_total ?? obj.amount_paid ?? obj.amount ?? null;
  const currency = String(obj.currency ?? meta.currency ?? "usd").toUpperCase();
  const order = await env.DB.prepare(
    "SELECT id, account_id, tier, period, amount_usd, currency, status FROM orders WHERE provider = 'stripe' AND provider_order_id = ?1",
  ).bind(orderId).first().catch(() => null);
  const checkoutId = obj.parent?.payment_intent?.checkout_session?.id ?? obj.parent?.checkout_session?.id ?? orderId;
  const durable = order ?? (checkoutId ? await env.DB.prepare(
    "SELECT id, account_id, tier, period, amount_usd, currency, status FROM orders WHERE provider = 'stripe' AND provider_order_id = ?1",
  ).bind(checkoutId).first().catch(() => null) : null);
  if (!durable || !accountId || !tier || !TIERS[tier]) return { ok: true, ignored: "unmatched_order" };
  if (durable.status !== "pending" && durable.status !== "open") return { ok: true, ignored: "already_settled" };
  if (durable.currency.toUpperCase() !== currency || Math.abs(Number(durable.amount_usd) - Number(paid) / 100) > 0.001) {
    return { ok: true, ignored: "amount_mismatch" };
  }
  await env.DB.prepare(
    `INSERT INTO plans (account_id, tier, period, provider, provider_order_id, granted_at)
     VALUES (?1, ?2, ?3, 'stripe', ?4, ?5)
     ON CONFLICT (account_id) DO UPDATE SET tier = excluded.tier, period = excluded.period,
       provider = excluded.provider, provider_order_id = excluded.provider_order_id, granted_at = excluded.granted_at`,
  ).bind(accountId, tier, period, orderId, new Date().toISOString()).run();
  await env.DB.prepare("UPDATE orders SET status = 'paid', metadata = ?2 WHERE id = ?1")
    .bind(durable.id, JSON.stringify({ fulfilled_via: source, event: kind })).run();
  return { ok: true, action: "granted", tier, period };
}

// POST /api/pay/relay — Shipsite's relay probe and a signed mirror of the
// webhook events. Fails closed without OWNER_RELAY_SECRET, verifies the
// Stripe-Signature (freshness, then constant-time HMAC) before anything on
// the payload is read, and never grants from an unverified body.
export async function handlePayRelay(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const secret = env.OWNER_RELAY_SECRET;
  if (!secret) return json({ error: "relay_secret_missing" }, 503);
  const raw = await request.text();
  const verified = await verifyStripeSignature(request.headers.get("Stripe-Signature"), raw, secret);
  if (!verified.ok) return json({ error: verified.error }, verified.status);
  let event; try { event = JSON.parse(raw); } catch { return json({ error: "invalid_payload" }, 400); }

  const type = event?.type;
  // The signed probe is answered before any transaction validation and never
  // touches business data: both fields are compared to the configuration.
  if (type === "shipsite.relay.probe") {
    const host = relayHost(env);
    const project = relayProject(env);
    const hostOk = Boolean(host) && String(event.host ?? "").toLowerCase() === host;
    const projectOk = Boolean(project) && String(event.project ?? "").trim() === project;
    if (!hostOk || !projectOk) return json({ error: "relay_forbidden" }, 403);
    return new Response(null, { status: 204, headers: { "X-Shipsite-Relay-Host": host } });
  }

  // Real events: an id on the transaction object is required, then the same
  // verified, idempotent fulfillment the webhook uses.
  const obj = event?.data?.object ?? {};
  if (typeof obj.id !== "string" || !obj.id) return json({ error: "missing_transaction_id" }, 400);
  await applyPaymentEvent(env, event, "relay");
  return new Response(null, { status: 204 });
}

function payMode(env) {
  const test = env.PAYMENT_TEST_SECRET_KEY;
  const live = env.PAYMENT_SECRET_KEY;
  if (env.SHIPSITE_ENVIRONMENT === "production" && live) return live.startsWith("sk_live_") || live.startsWith("rk_live_") ? "live" : "test";
  if (!env.SHIPSITE_ENVIRONMENT || env.SHIPSITE_ENVIRONMENT === "production") return live ? (live.startsWith("sk_live_") || live.startsWith("rk_live_") ? "live" : "test") : test ? "test" : null;
  return test ? "test" : live ? "live" : null;
}

export async function handlePay(request, env, path, url) {
  const mode = payMode(env);
  if (path === "/api/pay/relay") {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    return handlePayRelay(request, env);
  }
  if (path === "/api/pay/plan") {
    const limits = (t) => ({ saved_reports: t.savedReports, compared_stores: t.comparisonStores, history_months: t.historyMonths });
    const plan = (id, t) => ({ tier: id, name: t.label, price_usd: t.period === "year" ? t.priceAnnual : t.priceMonthly, period: t.period === "year" ? "year" : "month", limits: limits(t) });
    // A visitor without a verified session sees only the free plan and the
    // public payment facts; tier prices and private grants stay behind
    // verification.
    const session = await sessionOf(env, request);
    const base = { default_plan: plan("free", TIERS.free), mode: mode ?? "setup", keysBound: Boolean(mode) };
    if (!session) return json(base);
    return json({
      ...base,
      tiers: TIERS,
      plans: Object.entries(TIERS).map(([id, t]) => plan(id, t)),
    });
  }
  // Plain facts about this site's payment wiring: whether checkout can run
  // (keysBound) and which mode the charging key is in, the project the
  // products belong to, and the price ids checkout charges with per tier.
  // No secrets, no store names — a status probe a buyer or the platform can
  // read without starting an order.
  if (path === "/api/pay/status") {
    const products = {};
    for (const tier of Object.keys(TIERS)) {
      const priceId = env[`STRIPE_PRICE_${tier.toUpperCase().replace(/-/g, "_")}`];
      if (priceId) products[tier] = priceId;
    }
    return json({
      keysBound: Boolean(mode),
      mode: mode ?? "setup",
      project: env.SHIPSITE_PROJECT_ID ?? null,
      products,
    });
  }
  if (path === "/api/pay/checkout") {
    if (!mode) {
      // Payment is not wired in this environment yet: a visitor who clicks a
      // buy link still gets a page — the pricing page's plain-words notice —
      // never raw JSON. A fetch call keeps the JSON contract.
      if (isBrowserNavigation(request)) {
        const plan = url.searchParams.get("plan") ?? "";
        return redirect(`/pricing/?checkout=error&plan=${encodeURIComponent(plan)}`);
      }
      return json({ error: "stripe_not_connected" }, 503);
    }
    if (!await rateLimit(env, request, "checkout", 10)) return json({ error: "rate_limited" }, 429);
    const rawTier = url.searchParams.get("plan") ?? url.searchParams.get("tier") ?? "";
    const alias = { "pro_yearly": "pro-annual", "studio_yearly": "studio-annual" };
    const requested = alias[rawTier] ?? rawTier;
    const isAnnual = requested.endsWith("-annual") || url.searchParams.get("period") === "annual";
    const tier = isAnnual ? requested.replace(/-annual$/, "") : requested;
    if (!TIERS[tier] || tier === "free") return json({ error: "unknown_plan" }, 400);
    const session = await sessionOf(env, request);
    if (!session) {
      // A signed-out visitor who presses buy is sent to sign in first, with
      // this checkout as where to return; sign-in turns back on when the
      // owner adds the Google client. Until then the pricing page shows a
      // plain-English notice with the site's own sign-in control.
      if (isBrowserNavigation(request)) {
        const plan = url.searchParams.get("plan") ?? "";
        return redirect(`/pricing/?checkout=signin&plan=${encodeURIComponent(plan)}`);
      }
      return json({ error: "sign_in_required" }, 409);
    }
    if (!env.DB) return json({ error: "backend_unavailable" }, 503);
    // Create a Stripe Checkout session for the tier's price; the checkout
    // completes through Stripe's hosted page and /api/pay/webhook grants it.
    const period = isAnnual ? "year" : "month";
    const annualTier = TIERS[`${tier}-annual`];
    if (isAnnual && !annualTier) return json({ error: "unknown_plan" }, 400);
    const chargeTier = isAnnual ? `${tier}-annual` : tier;
    // The price ids come from wrangler.toml vars per environment: the preview
    // charges the test-mode prices, production the live ones.
    const priceId = env[`STRIPE_PRICE_${chargeTier.toUpperCase().replace(/-/g, "_")}`];
    const couponId = period === "month" ? env[`STRIPE_COUPON_${tier.toUpperCase()}`] : null;
    // One-time packs are charged in payment mode; recurring plans in
    // subscription mode. The interval is fixed by the plan, so a request for
    // the wrong period is rejected before anything is created.
    if (period !== TIERS[chargeTier].period) return json({ error: "wrong_interval" }, 400);
    // Every plan in the contract is recurring: monthly and annual alike run
    // in subscription mode. One-time packs would use payment mode; none exist.
    const payFormMode = "subscription";
    // The intro price is for first-time customers only: a returning buyer
    // checks out at the regular price.
    const isReturning = couponId
      ? Boolean(await env.DB.prepare("SELECT account_id FROM plans WHERE account_id = ?1 LIMIT 1").bind(session.id).first().catch(() => null))
      : true;
    const origin = new URL(request.url).origin;
    const form = new URLSearchParams({
      mode: payFormMode,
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
      const amountCents = (isAnnual ? TIERS[chargeTier].priceAnnual : TIERS[chargeTier].priceMonthly) * 100;
      form.set("line_items[0][price_data][currency]", "usd");
      form.set("line_items[0][price_data][product_data][name]", `Store Analyzer ${TIERS[chargeTier].label}`);
      form.set("line_items[0][price_data][unit_amount]", String(amountCents));
      if (isAnnual) form.set("line_items[0][price_data][recurring][interval]", "year");
    }
    if (couponId && !isReturning) form.set("discounts[0][coupon]", couponId);
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${payKey(env, mode)}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.url) return json({ error: "checkout_failed" }, 502);
    // The provider's hosted page is the next step for a browser navigation
    // too: a link opens it directly, while fetch calls keep the JSON body.
    if (isBrowserNavigation(request)) return redirect(data.url);
    return json({ url: data.url });
  }
  if (path === "/api/pay/webhook") {
    const raw = await request.text();
    // The signature comes first: a wrong, missing or malformed
    // Stripe-Signature is always a 400 the provider accepts as a refusal —
    // never a 503 it would retry. verifyStripeSignature parses the header,
    // checks the timestamp window and compares every v1 value in constant
    // time. With no secret configured a request can never verify, so a bad
    // signature stays a 400 here and only a well-formed, verified event can
    // reach the configuration check below.
    const secret = String(env.PAYMENT_WEBHOOK_SECRET ?? env.PAYMENT_TEST_WEBHOOK_SECRET ?? "").trim();
    const signatureCheck = await verifyStripeSignature(request.headers.get("Stripe-Signature"), raw, secret || null);
    if (!signatureCheck.ok) {
      return json({ error: signatureCheck.error }, signatureCheck.status === 401 ? 400 : signatureCheck.status);
    }
    if (!secret) return new Response("webhook not configured", { status: 503 });
    let event; try { event = JSON.parse(raw); } catch { return new Response("bad payload", { status: 400 }); }
    // fulfillStripeEvent is the shared fulfillment both this webhook and the
    // platform relay use; it is already verified here and dedupes by effect
    // and Stripe event id. {received:true} only after the DB writes commit.
    try {
      const result = await fulfillStripeEvent(event, env);
      return fulfillmentResponse(result);
    } catch {
      return new Response("fulfillment failed", { status: 500 });
    }
  }
  if (path === "/api/pay/return") {
    // A visitor opening a backend address gets a page or a redirect, never raw JSON.
    return Response.redirect(`${new URL(request.url).origin}/pricing/?checkout=returned`, 302);
  }
  if (path === "/api/pay/portal") {
    if (!mode) {
      // Billing is not wired in this environment yet: a visitor opening the
      // portal gets the pricing page's plain-words notice, never raw JSON.
      if (isBrowserNavigation(request)) return redirect("/pricing/?checkout=error&plan=");
      return json({ error: "stripe_not_connected" }, 503);
    }
    const session = await sessionOf(env, request);
    if (!session) {
      // A portal link a visitor opens must give a page, not raw JSON: the
      // pricing page explains it and shows the site's sign-in control.
      if (isBrowserNavigation(request)) return redirect("/pricing/?checkout=signin&plan=");
      return json({ error: "sign_in_required" }, 409);
    }
    // The signed-in buyer manages or cancels their subscription on the
    // payment platform's own hosted billing portal, opened against the
    // customer record this email paid with (created once when missing).
    const origin = new URL(request.url).origin;
    const email = String(session.email ?? "").trim();
    const key = payKey(env, mode);
    if (email && key) {
      const auth = { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" };
      const found = await fetch(`https://api.stripe.com/v1/customers?email=${encodeURIComponent(email)}&limit=1`, { headers: auth });
      const foundData = await found.json().catch(() => null);
      let customer = foundData?.data?.[0]?.id;
      if (!customer) {
        const created = await fetch("https://api.stripe.com/v1/customers", {
          method: "POST",
          headers: auth,
          body: new URLSearchParams({ email, "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID ?? "" }).toString(),
        });
        const createdData = await created.json().catch(() => null);
        customer = createdData?.id;
      }
      if (customer) {
        const portal = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
          method: "POST",
          headers: auth,
          body: new URLSearchParams({ customer, return_url: `${origin}/pricing/` }).toString(),
        });
        const portalData = await portal.json().catch(() => null);
        if (portal.ok && portalData?.url) {
          if (isBrowserNavigation(request)) return redirect(portalData.url);
          return json({ url: portalData.url });
        }
      }
    }
    if (isBrowserNavigation(request)) return redirect("/pricing/?checkout=error&plan=");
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
