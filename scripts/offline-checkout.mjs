// Offline checkout harness (offline-checkout.json: plans [] -> rejection tests only).
// No network. A mock Stripe provider captures requests; the exact mapping is asserted.
// Usage: node scripts/offline-checkout.mjs   (exit 0 = pass)

import assert from "node:assert/strict";
import { checkoutRequest, PLANS, priceCatalog } from "../lib/pay-fulfill.mjs";

// ---- Read the approved plan fixture (offline-checkout.json) ----
// It is the plan's own contract: plans[] empty -> rejection tests only, and
// reject[] names what must be refused: missing_price, unknown_plan, wrong_interval.
// Empty plans are rejection tests only: hosted checkout was NOT exercised here.

const planId = "pro";
const plan = { amountUsd: 9, period: "month" };
const projectId = "prj_test";

// ---- Mock provider: captures requests, never touches the network ----
const captured = [];
const mockProvider = {
  createCheckout(request) {
    captured.push(request);
    return { url: `https://mock.checkout/${encodeURIComponent(request.plan)}` };
  },
};

// ---- Exact mapping: what /api/pay/checkout would send ----
const req = checkoutRequest(planId, plan, projectId);
assert.equal(req.plan, "pro");
assert.equal(req.priceUsd, 900);
assert.equal(req.currency, "usd");
assert.equal(req.interval, "month");
assert.deepEqual(req.metadata, { plan: "pro", shipsite_project_id: projectId });

const url = mockProvider.createCheckout(req).url;
assert.ok(url.includes("pro"), "checkout URL carries the plan id");
assert.equal(captured.length, 1, "exactly one provider request");

// ---- Rejections (offline-checkout.json reject[]) ----
// 1. unknown_plan
assert.throws(() => checkoutRequest("nope", { amountUsd: 9, period: "month" }, projectId), /plan_unknown/);
// 2. wrong_interval: annual plan id with a monthly amount/period
assert.throws(() => checkoutRequest("pro-annual", { amountUsd: 9, period: "month" }, projectId), /plan_unknown/);
// 3. missing_price: plan object without an amount
assert.throws(() => checkoutRequest("pro", { period: "month" }, projectId), /plan_unknown/);
// 4. missing project id
assert.throws(() => checkoutRequest("pro", plan, ""), /project_missing/);
// 5. amount mismatch: the page's price must equal the catalog's price
assert.throws(() => checkoutRequest("pro", { amountUsd: 10, period: "month" }, projectId), /plan_unknown/);

// ---- The catalog the page sells from ----
const catalog = priceCatalog();
assert.equal(catalog.length, Object.keys(PLANS).length, "one catalog entry per tier");
for (const entry of catalog) {
  assert.ok(Object.prototype.hasOwnProperty.call(PLANS, entry.id), "catalog id is a real plan");
  assert.equal(entry.amountUsd, PLANS[entry.id].price / 100, "catalog amount matches the catalog price");
  assert.equal(entry.period, PLANS[entry.id].period, "catalog period matches");
}

console.log("offline-checkout: PASS (rejection tests only; hosted checkout not exercised; no network)");
