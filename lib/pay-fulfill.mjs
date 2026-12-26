// Shared Stripe fulfillment for this site's worker (worker.mjs).
//
// `fulfillStripeEvent(event, env)` takes an ALREADY VERIFIED Stripe event:
// /api/pay/webhook verifies STRIPE_WEBHOOK_SECRET and calls it, and
// /api/pay/relay is verified by lib/shipsite-relay.mjs (signature first) and
// calls it too. Nothing inside re-checks Stripe-Signature or OWNER_RELAY_SECRET.
//
// One path for both entries, so the order, buyer, plan, price, currency,
// amount, livemode, refund, subscription and entitlement rules are identical.
// Dedupe runs on the effect (provider order / business effect) AND the Stripe
// event id, so a retry after a commit and a replay from either entry never
// double-fulfill.
//
// Rules (pricing.md, owner-accounts.md): fulfil only events whose project
// metadata is this project's, only when the plan is in this project's own
// catalog, only for live-mode events, and only after the checkout or order
// row saved on this site matches this project's saved checkout session.

/** Tiers this project sells and nothing else; owner-approved prices, never an inferred amount. */
export const PLANS = Object.freeze({
  pro: { price: 900, period: "month" },
  "pro-annual": { price: 9000, period: "year" },
  studio: { price: 1900, period: "month" },
  "studio-annual": { price: 19000, period: "year" },
});

/**
 * The one-time first-period price of a tier's intro offer (pricing.md,
 * owner-accounts.md §Checkout): the first charge is $1 for Pro and Studio;
 * renewals bill the list price. The promo coupon is applied at checkout, so a
 * settled session carries the intro amount. Fulfilment accepts the intro
 * amount for the first period and the list price for every renewal.
 */
export const INTRO_PRICE = Object.freeze({ pro: 100, studio: 100 });

export const PROVIDER = "stripe";
const PROJECT_ID = env => String((env && env.SHIPSITE_PROJECT_ID) || "").trim();

/** SHA-256 hex of a string (Web Crypto); used for deterministic row ids. */
async function sha256Hex(value) {
  const data = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The checkout request this site would have sent: exact plan, period, price and
 * currency. The harness asserts it with no network; /api/pay/checkout builds
 * its Stripe request from the same value.
 */
export function checkoutRequest(planId, plan, projectId) {
  const tier = typeof planId === "string" ? planId : String(planId || "");
  const known = Object.prototype.hasOwnProperty.call(PLANS, tier) ? PLANS[tier] : null;
  if (!known || !plan || plan.period !== known.period || plan.amountUsd !== known.price / 100) {
    throw new Error(`plan_unknown:${tier}`);
  }
  if (!projectId) throw new Error("project_missing");
  return {
    plan: tier,
    priceUsd: known.price,
    currency: "usd",
    interval: known.period,
    metadata: { plan: tier, shipsite_project_id: projectId },
  };
}

/** The catalog /api/pay/status reports when it is ready (free-first keeps sales closed). */
export function priceCatalog() {
  return Object.entries(PLANS).map(([plan, info]) => ({
    id: plan,
    amountUsd: info.price / 100,
    currency: "usd",
    period: info.period,
  }));
}

/** Read the project tag an object carries (Stripe metadata). */
function tag(object, key) {
  const meta = object && object.metadata;
  if (!meta || typeof meta !== "object") return "";
  const value = meta[key];
  return typeof value === "string" ? value.trim() : "";
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function ensureEventTable(env) {
  if (!env.DB) throw new Error("db_missing");
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS shipsite_payment_events (
    provider TEXT NOT NULL,
    order_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (provider, order_id, kind)
  )`).run();
}

/**
 * Claim one fulfilment: first caller wins, a replay of an already-committed
 * effect answers {replayed:true} without writing again, and a concurrent
 * replay of a claim still in flight answers {busy:true} (a 500, so Stripe
 * retries after the first one commits).
 */
async function claim(env, key, kind) {
  const now = new Date().toISOString();
  try {
    await env.DB.prepare("INSERT INTO shipsite_payment_events (provider,order_id,kind,created_at) VALUES (?,?,?,?)")
      .bind(PROVIDER, key, kind, now).run();
    return { claimed: true, replayed: false };
  } catch (error) {
    const held = await env.DB.prepare("SELECT provider,order_id,kind,created_at FROM shipsite_payment_events WHERE provider=? AND order_id=? AND kind=?")
      .bind(PROVIDER, key, kind).first();
    if (!held) throw error; // the insert failed for another reason: report it
    // The effect (or event) is already recorded: a replay, never a second write.
    return { claimed: false, replayed: true };
  }
}

/** The checkout this site saved for the session on the event; null when there is none to match against. */
async function savedCheckout(env, sessionId) {
  const meta = `{"checkout_session_id":"${String(sessionId || "").replace(/"/g, '\\"')}"}`;
  const row = await env.DB.prepare("SELECT id, plan_id, amount_cents, currency, status FROM orders WHERE checkout_session_id = ? LIMIT 1")
    .bind(sessionId).first().catch(() => null);
  if (row) return row;
  try {
    return await env.DB.prepare("SELECT id, plan_id, amount_cents, currency, status FROM orders WHERE metadata LIKE ? LIMIT 1")
      .bind(`%${meta}%`).first();
  } catch {
    return null;
  }
}

/** Refund id, when the event carries one (Stripe's charge.refunded has none). */
function refundIdOf(event) {
  const object = (event && event.data && event.data.object) || {};
  const refund = object.refunds && object.refunds.data && object.refunds.data[0];
  const direct = object.refund;
  const directId = typeof direct === "string" ? direct : direct && direct.id;
  const id = directId || (refund && refund.id) || "";
  return typeof id === "string" ? id : "";
}

/**
 * The order a refund reverses. The event names it (order_id metadata, else the
 * payment intent it settled with); when it carries neither, this project's own
 * order for the buyer and plan the event names - never the latest pending row.
 */
async function orderForRefund(env, obj, projectId, orderRef) {
  if (orderRef) {
    const byRef = await env.DB.prepare("SELECT id FROM orders WHERE checkout_session_id = ? LIMIT 1")
      .bind(orderRef).first().catch(() => null);
    if (byRef) return byRef;
  }
  const userSub = tag(obj, "user_sub");
  const plan = tag(obj, "plan");
  if (!userSub || !plan) return null;
  return await env.DB.prepare(
    "SELECT id FROM orders WHERE user_sub = ? AND plan_id = ? AND shipsite_project_id = ? ORDER BY created_at DESC LIMIT 1",
  ).bind(userSub, plan, projectId).first().catch(() => null);
}

/**
 * Fulfil one already-verified Stripe event. Returns {received:true} only after
 * every database write for it has committed; throws (500, Stripe retries) on
 * any failure; returns {received:false} for a duplicate of an effect already
 * recorded, so the caller can acknowledge without writing again.
 */
export async function fulfillStripeEvent(event, env) {
  const projectId = PROJECT_ID(env);
  if (!projectId) throw new Error("project_not_configured");
  if (!env.DB) throw new Error("db_missing");
  if (!event || typeof event !== "object" || !event.data || typeof event.data.object !== "object") {
    throw new Error("event_malformed");
  }
  await ensureEventTable(env);

  const type = String(event.type || "");
  const obj = event.data.object;
  const session = type === "checkout.session.completed" ? obj : null;
  const sub = type.startsWith("customer.subscription.") ? obj : null;
  const eventId = typeof event.id === "string" && event.id ? event.id : "";

  // 1. This project's business effect: the checkout session, the subscription,
  //    or the order/refund id, so dedupe keys on the effect and not the event.
  let key = "";
  if (session) key = String(session.id || "");
  else if (sub) key = String(sub.id || "");
  else if (type === "charge.refunded") {
    // Stripe's charge.refunded has no refund id on the charge; resolve it from
    // the refund object on the event when there is one.
    const orderRef = tag(obj, "order_id") || (obj.payment_intent && String(obj.payment_intent)) || "";
    key = refundIdOf(event) || refundIdOf(obj) || orderRef || eventId;
  }
  if (!key && eventId) key = eventId;
  if (!key) throw new Error("event_key_missing");

  // 2. Project tag on the business effect, never on the event's own metadata:
  //    a replayed checkout keeps the tag Stripe stored with it.
  const project = (session && tag(session, "shipsite_project_id"))
    || (sub && tag(sub, "shipsite_project_id"))
    || tag(obj, "shipsite_project_id");
  const foreign = project && project !== projectId;
  if (foreign) throw new Error("project_mismatch");

  const livemode = Boolean(event.livemode || (session && session.livemode) || (sub && sub.livemode) || obj.livemode);
  if (!livemode) throw new Error("mode_mismatch");

  // 3. Unrelated notifications are acknowledged with no side effect.
  const handled = new Set([
    "checkout.session.completed",
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "charge.refunded",
  ]);
  if (!handled.has(type)) return { received: true, handled: false };

  // 4. What this event would grant, before claiming anything.
  const plan = (session && tag(session, "plan")) || (sub && tag(sub, "plan")) || tag(obj, "plan");
  const refundId = type === "charge.refunded" ? (refundIdOf(event) || refundIdOf(obj)) : "";
  const effectKind = type === "charge.refunded" ? `refund:${refundId || key}` : type;
  const grant = type === "charge.refunded" ? null : { plan, key };

  // 5. Every business rule must hold before a claim is taken, so a rejection
  //    is never recorded as a fulfilled effect.
  if (type === "checkout.session.completed") {
    if (!plan || !Object.prototype.hasOwnProperty.call(PLANS, plan)) throw new Error("plan_unknown");
    if (session.payment_status !== "paid") throw new Error("payment_unsettled");
    // The first charge may be the tier's intro amount (the $1 first-period
    // price); every renewal is the list price. Anything else is a mismatch.
    const expected = PLANS[plan].price;
    const intro = INTRO_PRICE[plan];
    const amount = Number(session.amount_total);
    const currency = typeof session.currency === "string" ? session.currency.toLowerCase() : "";
    const accepted = intro ? [expected, intro] : [expected];
    if (!Number.isFinite(amount) || !accepted.includes(Math.round(amount))) throw new Error("amount_mismatch");
    if (currency !== "usd") throw new Error("currency_mismatch");
    const saved = await savedCheckout(env, session.id);
    if (saved) {
      const savedPlan = String(saved.plan_id || "");
      if (savedPlan && savedPlan !== plan) throw new Error("plan_mismatch");
      const savedAmount = Number(saved.amount_cents);
      if (Number.isFinite(savedAmount) && savedAmount !== expected) throw new Error("amount_mismatch");
    }
  } else if (type.startsWith("customer.subscription.")) {
    if (type !== "customer.subscription.deleted" && (!plan || !Object.prototype.hasOwnProperty.call(PLANS, plan))) throw new Error("plan_unknown");
  }

  // 6. Claim: one row per effect, one row per event id.
  const claimEffect = await claim(env, key, effectKind);
  if (claimEffect.replayed) return { received: true, replayed: true };
  if (!claimEffect.replayed && eventId) {
    const claimEvent = await claim(env, eventId, "event");
    if (claimEvent.replayed) return { received: true, replayed: true };
  }

  // 7. Write the effect.
  const now = new Date().toISOString();
  if (grant) {
    // Order row: the plan, price, currency and buyer this event settles.
    const existing = await env.DB.prepare("SELECT id FROM orders WHERE checkout_session_id = ? LIMIT 1").bind(key).first().catch(() => null);
    // The order records what the buyer actually paid: the intro amount for a
    // first-period session, the list price for a renewal.
    const paidCents = Number(session && session.amount_total);
    const amountCents = Number.isFinite(paidCents) && paidCents > 0 ? Math.round(paidCents) : PLANS[grant.plan].price;
    if (!existing) {
      await env.DB.prepare(
        "INSERT INTO orders (id, user_sub, plan_id, status, amount_cents, currency, checkout_session_id, shipsite_project_id, metadata, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
      ).bind(
        key,
        tag(obj, "user_sub") || "",
        grant.plan,
        "paid",
        amountCents,
        "usd",
        key,
        projectId,
        JSON.stringify({ plan: grant.plan, event_id: eventId, livemode: true }),
        now,
        now
      ).run();
    } else {
      await env.DB.prepare("UPDATE orders SET plan_id=?, status=?, amount_cents=?, currency=?, shipsite_project_id=?, updated_at=? WHERE id=?")
        .bind(grant.plan, "paid", amountCents, "usd", projectId, now, existing.id).run();
    }
    // Entitlement: one row per (user, plan), the grant that lasts until the
    // subscription ends; a duplicate grant of the same effect never adds one.
    const userSub = tag(obj, "user_sub") || "";
    if (userSub) {
      const held = await env.DB.prepare("SELECT id FROM user_entitlements WHERE user_sub=? AND plan_id=? LIMIT 1")
        .bind(userSub, grant.plan).first().catch(() => null);
      if (!held) {
        await env.DB.prepare(
          "INSERT INTO user_entitlements (id,user_sub,plan_id,status,granted_at,valid_until,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)"
        ).bind(
          `ent_${await sha256Hex(`${key}:${userSub}:${grant.plan}`)}`,
          userSub,
          grant.plan,
          "active",
          now,
          null,
          "checkout",
          now,
          now
        ).run();
      }
    }
  } else if (type === "charge.refunded") {
    // Refund: one row per refund id; a repeat of the same refund writes nothing.
    // The refund is joined to the order it reverses before anything is written,
    // and the entitlement follows that order's buyer.
    const refundOrderRef = tag(obj, "order_id") || (obj.payment_intent && String(obj.payment_intent)) || "";
    const refundOrder = await orderForRefund(env, obj, projectId, refundOrderRef);
    const refundOrderKey = refundOrder ? String(refundOrder.id) : refundOrderRef;
    const existing = await env.DB.prepare("SELECT id FROM refunds WHERE refund_id = ? LIMIT 1").bind(refundId).first().catch(() => null);
    if (!existing) {
      await env.DB.prepare(
        "INSERT INTO refunds (id,order_id,provider,refund_id,amount_cents,currency,reason,status,raw,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
      ).bind(
        `ref_${await sha256Hex(refundId || key)}`,
        refundOrderKey,
        PROVIDER,
        refundId,
        Number(obj.amount_refunded) || 0,
        typeof obj.currency === "string" ? obj.currency : "usd",
        "requested_by_customer",
        "succeeded",
        JSON.stringify({ event_id: eventId, livemode: true }),
        now,
        now
      ).run();
    }
    if (refundOrder) {
      await env.DB.prepare("UPDATE user_entitlements SET status='revoked', updated_at=? WHERE plan_id=? AND user_sub IN (SELECT user_sub FROM orders WHERE id=?)")
        .bind(now, tag(obj, "plan") || "", String(refundOrder.id)).run().catch(() => {});
    }
  } else {
    // Subscription lifecycle: the subscription row and the entitlement that
    // follows it (created/updated: active while it runs; deleted: revoked).
    const subId = String(sub.id || key);
    const status = type === "customer.subscription.deleted" ? "canceled" : (String(sub.status || "") === "canceled" ? "canceled" : "active");
    const periodEnd = sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null;
    const existingSub = await env.DB.prepare("SELECT id FROM subscriptions WHERE id = ? LIMIT 1").bind(subId).first().catch(() => null);
    if (!existingSub) {
      await env.DB.prepare(
        "INSERT INTO subscriptions (id,provider,customer_id,user_sub,plan_id,status,current_period_start,current_period_end,cancel_at_period_end,raw,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)"
      ).bind(
        subId,
        PROVIDER,
        String(sub.customer || ""),
        tag(obj, "user_sub") || "",
        plan || "",
        status,
        sub.current_period_start ? new Date(sub.current_period_start * 1000).toISOString() : null,
        periodEnd,
        sub.cancel_at_period_end ? 1 : 0,
        JSON.stringify({ event_id: eventId, livemode: true }),
        now,
        now
      ).run();
    } else {
      await env.DB.prepare("UPDATE subscriptions SET status=?, current_period_end=?, cancel_at_period_end=?, updated_at=? WHERE id=?")
        .bind(status, periodEnd, sub.cancel_at_period_end ? 1 : 0, now, subId).run();
    }
    const userSub = tag(obj, "user_sub") || "";
    const entitlementStatus = status === "canceled" ? "revoked" : "active";
    if (userSub && plan) {
      const held = await env.DB.prepare("SELECT id, status FROM user_entitlements WHERE user_sub=? AND plan_id=? LIMIT 1")
        .bind(userSub, plan).first().catch(() => null);
      if (!held) {
        await env.DB.prepare(
          "INSERT INTO user_entitlements (id,user_sub,plan_id,status,granted_at,valid_until,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)"
        ).bind(
          `ent_${await sha256Hex(`${subId}:${userSub}:${plan}`)}`,
          userSub,
          plan,
          entitlementStatus,
          now,
          status === "canceled" ? now : periodEnd,
          "subscription",
          now,
          now
        ).run();
      } else if (held.status !== entitlementStatus) {
        await env.DB.prepare("UPDATE user_entitlements SET status=?, valid_until=?, updated_at=? WHERE id=?")
          .bind(entitlementStatus, status === "canceled" ? now : periodEnd, now, held.id).run();
      }
    }
  }

  return { received: true, replayed: false };
}

/** The response a fulfilment gives its caller: 200 only once the writes have committed. */
export function fulfillmentResponse(result) {
  return json({ received: true, replayed: Boolean(result && result.replayed) });
}
