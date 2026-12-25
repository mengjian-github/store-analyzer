// Offline checkout + fulfillment harness (no network, no credentials).
// Run: node test/offline-checkout.mjs
//
// Asserts, against the approved offline-checkout.json contract:
//   1. checkoutRequest() maps every plan to the exact price, currency and period,
//      stamps shipsite_project_id, and rejects unknown plans, wrong periods and
//      missing prices.
//   2. fulfillStripeEvent() (already-verified events only) writes the order,
//      buyer, plan, price, currency and entitlement with exact values; dedupes
//      by order/business effect and Stripe event id across two entries
//      (webhook + relay); rejects foreign project, test mode and amount/currency
//      mismatches; refunds revoke the entitlement.
import assert from "node:assert/strict";
import { checkoutRequest, fulfillStripeEvent, PLANS, fulfillmentResponse } from "../lib/pay-fulfill.mjs";

// ---- Approved contract (.shipsite/plan/offline-checkout.json) ----
const contract = {
  offlineOnly: true,
  plans: [
    { planId: "pro", interval: "month", amountUsd: 9 },
    { planId: "pro-annual", interval: "year", amountUsd: 90 },
    { planId: "studio", interval: "month", amountUsd: 19 },
    { planId: "studio-annual", interval: "year", amountUsd: 190 },
  ],
  reject: ["missing_price", "unknown_plan", "wrong_interval"],
};

const PROJECT = "01KZPQZVJ2N6Z7VX0V2Q8P4M9T";

// ---- Minimal in-memory D1 stand-in (only what fulfillment touches) ----
function makeDb() {
  const tables = {
    shipsite_payment_events: new Map(), // (provider|order|kind) -> row
    orders: [],
    user_entitlements: [],
    subscriptions: [],
    refunds: [],
  };
  const keyOf = (provider, order_id, kind) => `${provider}|${order_id}|${kind}`;

  const runSql = (sql, binds) => {
    const s = sql.replace(/\s+/g, " ").trim();
    if (/^CREATE TABLE IF NOT EXISTS shipsite_payment_events/i.test(s)) return { success: true };
    if (/^INSERT INTO shipsite_payment_events/i.test(s)) {
      const [provider, order_id, kind, created_at] = binds;
      const k = keyOf(provider, order_id, kind);
      if (tables.shipsite_payment_events.has(k)) throw new Error("UNIQUE constraint failed");
      tables.shipsite_payment_events.set(k, { provider, order_id, kind, created_at });
      return { success: true };
    }
    if (/^SELECT provider,order_id,kind,created_at FROM shipsite_payment_events/i.test(s)) {
      const row = tables.shipsite_payment_events.get(keyOf(binds[0], binds[1], binds[2]));
      return row ? { ...row } : null;
    }
    if (/^UPDATE shipsite_payment_events SET created_at/i.test(s)) {
      const k = keyOf(binds[1], binds[2], binds[3]);
      const row = tables.shipsite_payment_events.get(k);
      if (row) row.created_at = binds[0];
      return { success: true };
    }
    if (/^SELECT id, plan_id, amount_cents, currency, status FROM orders WHERE checkout_session_id/i.test(s)) {
      return tables.orders.find((o) => o.checkout_session_id === binds[0]) || null;
    }
    if (/^SELECT id FROM orders WHERE user_sub/i.test(s)) {
      const row = tables.orders
        .filter((o) => o.user_sub === binds[0] && o.plan_id === binds[1] && o.shipsite_project_id === binds[2])
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
        .pop() || null;
      return row ? { id: row.id } : null;
    }
    if (/^SELECT id FROM orders WHERE checkout_session_id/i.test(s)) {
      return tables.orders.find((o) => o.checkout_session_id === binds[0]) || null;
    }
    if (/^SELECT id, plan_id, amount_cents, currency, status FROM orders WHERE metadata LIKE/i.test(s)) {
      const needle = binds[0].slice(2, -2); // strip %...%
      return tables.orders.find((o) => String(o.metadata || "").includes(needle)) || null;
    }
    if (/^INSERT INTO orders/i.test(s)) {
      const cols = ["id", "user_sub", "plan_id", "status", "amount_cents", "currency",
        "checkout_session_id", "shipsite_project_id", "metadata", "created_at", "updated_at"];
      const row = Object.fromEntries(cols.map((c, i) => [c, binds[i]]));
      tables.orders.push(row);
      return { success: true };
    }
    if (/^UPDATE orders SET/i.test(s)) {
      const row = tables.orders.find((o) => o.id === binds[7]);
      if (row) Object.assign(row, { plan_id: binds[0], status: binds[1], amount_cents: binds[2],
        currency: binds[3], shipsite_project_id: binds[4], updated_at: binds[5] });
      return { success: true };
    }
    if (/^SELECT id FROM user_entitlements WHERE user_sub=\? AND plan_id/i.test(s)) {
      return tables.user_entitlements.find((e) => e.user_sub === binds[0] && e.plan_id === binds[1]) || null;
    }
    if (/^SELECT id, status FROM user_entitlements WHERE user_sub/i.test(s)) {
      return tables.user_entitlements.find((e) => e.user_sub === binds[0] && e.plan_id === binds[1]) || null;
    }
    if (/^INSERT INTO user_entitlements/i.test(s)) {
      const cols = ["id", "user_sub", "plan_id", "status", "granted_at", "valid_until", "source", "created_at", "updated_at"];
      tables.user_entitlements.push(Object.fromEntries(cols.map((c, i) => [c, binds[i]])));
      return { success: true };
    }
    if (/^UPDATE user_entitlements SET status='revoked'/i.test(s)) {
      const planId = binds[1];
      const order = tables.orders.find((o) => o.id === binds[2] || o.checkout_session_id === binds[2]) || null;
      for (const e of tables.user_entitlements) {
        if (e.plan_id === planId && order && e.user_sub === order.user_sub) {
          e.status = "revoked";
          e.updated_at = binds[0];
        }
      }
      return { success: true };
    }
    if (/^UPDATE user_entitlements SET status=\?/i.test(s)) {
      const row = tables.user_entitlements.find((e) => e.id === binds[3]);
      if (row) Object.assign(row, { status: binds[0], valid_until: binds[1], updated_at: binds[2] });
      return { success: true };
    }
    if (/^SELECT id FROM refunds WHERE refund_id/i.test(s)) {
      return tables.refunds.find((r) => r.refund_id === binds[0]) || null;
    }
    if (/^INSERT INTO refunds/i.test(s)) {
      const cols = ["id", "order_id", "provider", "refund_id", "amount_cents", "currency", "reason", "status", "raw", "created_at", "updated_at"];
      tables.refunds.push(Object.fromEntries(cols.map((c, i) => [c, binds[i]])));
      return { success: true };
    }
    if (/^SELECT id FROM subscriptions WHERE id = \?/i.test(s)) {
      return tables.subscriptions.find((s2) => s2.id === binds[0]) || null;
    }
    if (/^INSERT INTO subscriptions/i.test(s)) {
      const cols = ["id", "provider", "customer_id", "user_sub", "plan_id", "status",
        "current_period_start", "current_period_end", "cancel_at_period_end", "raw", "created_at", "updated_at"];
      tables.subscriptions.push(Object.fromEntries(cols.map((c, i) => [c, binds[i]])));
      return { success: true };
    }
    if (/^UPDATE subscriptions SET/i.test(s)) {
      const row = tables.subscriptions.find((s2) => s2.id === binds[6]);
      if (row) Object.assign(row, { status: binds[0], current_period_end: binds[1],
        cancel_at_period_end: binds[2], updated_at: binds[3] });
      return { success: true };
    }
    throw new Error(`unexpected sql: ${s.slice(0, 80)}`);
  };

  const db = {
    prepare(sql) {
      const binds = [];
      const stmt = {
        bind(...args) { binds.push(...args); return stmt; },
        async run() { return runSql(sql, binds); },
        async first() { return runSql(sql, binds); },
      };
      return stmt;
    },
  };
  return { db, tables };
}

const env = { SHIPSITE_PROJECT_ID: PROJECT };
let passed = 0;
const ok = (name) => { passed += 1; console.log(`ok ${passed} - ${name}`); };

// ---- 1. Exact plan mapping ----
for (const p of contract.plans) {
  const req = checkoutRequest(p.planId, { period: p.interval, amountUsd: p.amountUsd }, PROJECT);
  assert.equal(req.plan, p.planId);
  assert.equal(req.priceUsd, Math.round(p.amountUsd * 100));
  assert.equal(req.currency, "usd");
  assert.equal(req.interval, p.interval);
  assert.equal(req.metadata.shipsite_project_id, PROJECT);
  assert.equal(req.metadata.plan, p.planId);
  ok(`checkoutRequest exact mapping for ${p.planId}`);
}

// Rejections: unknown plan, wrong period, missing price.
assert.throws(() => checkoutRequest("enterprise", { period: "month", amountUsd: 99 }, PROJECT), /plan_unknown/);
assert.throws(() => checkoutRequest("pro", { period: "year", amountUsd: 9 }, PROJECT), /plan_unknown/);
assert.throws(() => checkoutRequest("pro", { period: "month" }, PROJECT), /plan_unknown/);
assert.throws(() => checkoutRequest("pro", { period: "month", amountUsd: 9 }, ""), /project_missing/);
ok("rejects unknown_plan, wrong_interval, missing_price");

// Catalog matches the contract exactly.
const catalog = Object.fromEntries(
  [["pro", 9, "month"], ["pro-annual", 90, "year"], ["studio", 19, "month"], ["studio-annual", 190, "year"]]
    .map(([id, amountUsd, period]) => [id, { amountUsd, period }]));
assert.deepEqual(PLANS, Object.fromEntries(Object.entries(catalog)
  .map(([id, v]) => [id, { price: v.amountUsd * 100, period: v.period }])));
ok("PLANS catalog equals the approved pricing contract");

// ---- 2. Fulfillment: exact mapping, dedupe, rejections ----
const USER_SUB = "user_qa_1";
const eventFor = (over = {}) => ({
  id: "evt_test1",
  type: "checkout.session.completed",
  livemode: true,
  data: {
    object: {
      id: "cs_test_1",
      payment_status: "paid",
      amount_total: 900,
      currency: "usd",
      metadata: { plan: "pro", shipsite_project_id: PROJECT, user_sub: USER_SUB },
      ...over,
    },
  },
});

{
  const { db, tables } = makeDb();
  const e = envWith(env, db);
  const r1 = await fulfillStripeEvent(eventFor(), e);
  assert.deepEqual({ received: r1.received, replayed: r1.replayed }, { received: true, replayed: false });
  // Webhook entry commits: relay entry replays, no second write.
  const r2 = await fulfillStripeEvent(eventFor(), e);
  assert.equal(r2.replayed, true);
  assert.equal(tables.orders.length, 1);
  const order = tables.orders[0];
  assert.equal(order.plan_id, "pro");
  assert.equal(order.amount_cents, 900);
  assert.equal(order.currency, "usd");
  assert.equal(order.status, "paid");
  assert.equal(order.user_sub, USER_SUB);
  assert.equal(order.shipsite_project_id, PROJECT);
  assert.equal(order.checkout_session_id, "cs_test_1");
  assert.equal(tables.user_entitlements.length, 1);
  assert.equal(tables.user_entitlements[0].plan_id, "pro");
  assert.equal(tables.user_entitlements[0].status, "active");
  assert.equal(tables.user_entitlements[0].user_sub, USER_SUB);
  // A second Stripe event id for the same order replays too (effect dedupe).
  const r3 = await fulfillStripeEvent({ ...eventFor(), id: "evt_test2" }, e);
  assert.equal(r3.replayed, true);
  assert.equal(tables.orders.length, 1);
  const resp = fulfillmentResponse(r1);
  assert.equal(resp.status, 200);
  assert.equal(JSON.parse(await resp.text()).received, true);
  ok("exact fulfillment mapping, dedupe by effect and event id across webhook/relay");
}

{
  // Foreign project metadata is rejected before any write.
  const { db, tables } = makeDb();
  await assert.rejects(() => fulfillStripeEvent(eventFor({ metadata: { plan: "pro", shipsite_project_id: "other_project" } }), envWith(env, db)), /project_mismatch/);
  assert.equal(tables.orders.length, 0);
  ok("rejects foreign shipsite_project_id");
}
{
  // Test-mode events are rejected (livemode gate).
  const { db, tables } = makeDb();
  const ev = eventFor();
  ev.livemode = false;
  await assert.rejects(() => fulfillStripeEvent(ev, envWith(env, db)), /mode_mismatch/);
  assert.equal(tables.orders.length, 0);
  ok("rejects test-mode events");
}
{
  // Wrong amount / currency are rejected before any write.
  const { db, tables } = makeDb();
  await assert.rejects(() => fulfillStripeEvent(eventFor({ amount_total: 500 }), envWith(env, db)), /amount_mismatch/);
  await assert.rejects(() => fulfillStripeEvent(eventFor({ id: "evt_x", currency: "eur" }), envWith(env, db)), /currency_mismatch/);
  assert.equal(tables.orders.length, 0);
  ok("rejects amount_mismatch and currency_mismatch");
}
{
  // Unpaid checkout is not granted.
  const { db, tables } = makeDb();
  await assert.rejects(() => fulfillStripeEvent(eventFor({ payment_status: "unpaid" }), envWith(env, db)), /payment_unsettled/);
  assert.equal(tables.orders.length, 0);
  ok("rejects unsettled payment");
}
{
  // Unknown plan on the event is rejected.
  const { db, tables } = makeDb();
  await assert.rejects(() => fulfillStripeEvent(eventFor({ metadata: { plan: "enterprise", shipsite_project_id: PROJECT } }), envWith(env, db)), /plan_unknown/);
  assert.equal(tables.orders.length, 0);
  ok("rejects unknown plan");
}
{
  // Refund revokes the entitlement and records the refund once.
  const { db, tables } = makeDb();
  const e = envWith(env, db);
  await fulfillStripeEvent(eventFor(), e);
  const refundEvent = {
    id: "evt_ref1",
    type: "charge.refunded",
    livemode: true,
    data: {
      object: {
        id: "ch_1",
        amount_refunded: 900,
        currency: "usd",
        refund: "re_1",
        metadata: { plan: "pro", shipsite_project_id: PROJECT, user_sub: USER_SUB },
      },
    },
  };
  await fulfillStripeEvent(refundEvent, e);
  assert.equal(tables.refunds.length, 1);
  assert.equal(tables.refunds[0].refund_id, "re_1");
  assert.equal(tables.refunds[0].amount_cents, 900);
  assert.equal(tables.user_entitlements[0].status, "revoked");
  const again = await fulfillStripeEvent({ ...refundEvent, id: "evt_ref2" }, e);
  assert.equal(again.replayed, true);
  assert.equal(tables.refunds.length, 1);
  ok("refund records once and revokes the entitlement");
}
{
  // Unrelated notification: acknowledged with no side effect.
  const { db, tables } = makeDb();
  const r = await fulfillStripeEvent({ id: "evt_other", type: "invoice.paid", livemode: true, data: { object: { id: "in_1" } } }, envWith(env, db));
  assert.equal(r.received, true);
  assert.equal(r.handled, false);
  assert.equal(tables.orders.length, 0);
  ok("unrelated notifications acknowledged with no side effect");
}

console.log(`\n# offline checkout harness: ${passed} assertions groups passed (no network)`);

function envWith(base, db) {
  return { ...base, DB: db };
}
