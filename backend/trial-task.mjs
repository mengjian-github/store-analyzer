// Server-only trial_task settlement for shipsite_events.
//
// One row per logical analysis job that this site's own backend actually
// performed (/api/analyze/url). Browsers can never write this event: the
// analytics intake rejects the name, and settlement only runs inside the
// Worker after it has done the work itself. Replays and retries of the same
// logical job dedupe on the deterministic row id (INSERT OR IGNORE).
//
// Unknowns are recorded as null — never inferred from the lane, the page's
// claims, a price or the current plan.

const sha256Hex = async (value) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

// Device-local work (in-tab analyzer for paste/file/sample on the non-report
// variants) never settles: it produces no server evidence.
const SAMPLE_MARKERS = /sample-store\.example|shipsite-sample|try-a-sample|localhost|127\.0\.0\.1/i;
const PROBE_MARKERS = /playwright|shipsite-check|headlesschrome|curl\//i;

export async function settleTrialTask(env, { request, body, response, session, allowanceFreeLimit }) {
  if (!env?.DB) return;
  const projectId = String(env.SHIPSITE_PROJECT_ID ?? "").trim() || null;
  if (!projectId) return;

  const userAgent = String(request.headers.get("User-Agent") ?? "");
  const mode = body && typeof body.url === "string" && body.url.trim() ? "url" : "html";
  const sourceKey = mode === "url"
    ? String(body?.url ?? "").trim().toLowerCase()
    : await sha256Hex(String(body?.html ?? ""));
  const variant = String(body?.variant ?? "report");
  // URL jobs carry the address in body.url; HTML jobs may tag it sourceUrl.
  const sourceLabel = String(mode === "url" ? body?.url : body?.sourceUrl ?? "");

  // Exclusions: the owner's and QA's own runs, built-in samples, probes and
  // tests are never production measurement.
  if (SAMPLE_MARKERS.test(sourceLabel.toLowerCase()) || PROBE_MARKERS.test(userAgent)) return;

  const now = new Date().toISOString();
  const stableJobId = await sha256Hex(JSON.stringify(["trial_task", projectId, mode, variant, sourceKey]));
  const id = "evs_" + (await sha256Hex(JSON.stringify(["trial_task", projectId, stableJobId]))).slice(0, 16);

  // Access from the actual entitlement reserved (packs included when such
  // rows ever exist); signed-out jobs reserve nothing, so access is null.
  let access = null;
  let accountSub = null;
  if (session) {
    accountSub = session.id;
    // The site's entitlement: the plan row granted by the webhook, with the
    // account's own plan as fallback. No pack table exists, so a pack would
    // contribute nothing today (never invented as paid).
    const row = await env.DB.prepare(
      "SELECT tier FROM plans WHERE account_id = ?1",
    ).bind(session.id).first().catch(() => null)
      ?? await env.DB.prepare("SELECT plan AS tier FROM accounts WHERE id = ?1")
        .bind(session.id).first().catch(() => null);
    const tier = String(row?.tier ?? "");
    if (tier) access = tier === "free" ? "free" : "paid";
  }

  // Outcome from the actual delivery: ok only when the server produced a
  // usable report, error for every other ending.
  const payload = await response.clone().json().catch(() => null);
  const outcome = response.status === 200 && payload?.report?.rows?.length ? "ok" : "error";

  // hit: 1 exactly once per account, on the settled job that first reaches
  // the free allowance within its 30-day window; anonymous jobs never hit.
  let hit = 0;
  if (accountSub && Number.isFinite(allowanceFreeLimit) && allowanceFreeLimit > 0) {
    const countRow = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM shipsite_events WHERE name = 'trial_task' AND props LIKE ?1 AND created_at >= ?2",
    ).bind(`%"account":${JSON.stringify(accountSub)}%`,
      new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()).first().catch(() => null);
    const before = countRow?.n ?? 0;
    if (before + 1 === allowanceFreeLimit) hit = 1;
  }

  const props = JSON.stringify({
    id, // "evs_" + 16 hex — the row's own deterministic id, per the contract
    project: projectId,
    job_id: stableJobId,
    mode,
    variant,
    account: accountSub,
    access,
    outcome,
    // The job charges no USD-metered service (plain fetches, retries
    // included), so its actual cost is exactly zero — known, not unknown.
    cost_micros: 0,
    allowance_free_limit: Number.isFinite(allowanceFreeLimit) ? allowanceFreeLimit : null,
    hit,
    // No covered_from yet: this policy only starts measuring with this
    // deploy, so no continuous complete coverage window can be attested.
    covered_from: null,
  });

  // INSERT OR IGNORE against the partial unique index on dedupe_key (the
  // deterministic evs_ id): a replay or retry of the same logical job writes
  // no second row, and the first settled row stands.
  await env.DB.prepare(
    `INSERT OR IGNORE INTO shipsite_events (name, path, props, created_at, dedupe_key)
     VALUES ('trial_task', '/api/analyze/url', ?1, ?2, ?3)`,
  ).bind(props, now, id).run().catch(() => {});
}


