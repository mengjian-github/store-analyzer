"use client";

// /pricing/?checkout=signin&plan=<tier> — the page a visitor lands on when the
// Worker redirects an unauthenticated browser navigation away from
// /api/pay/checkout. It states in plain words that signing in is required
// before checkout, names the tier they tried to buy, and shows the site's own
// sign-in control (<AccountArea />, which links only once sign-in is ready).
// A fetch/JSON caller never reaches this: the API keeps its JSON answers.

import { useEffect, useState } from "react";
import { AccountArea } from "@/components/AccountArea";

const PLAN_NAMES: Record<string, string> = {
  pro: "Pro — $9 for the first month, then $19/mo",
  studio: "Studio — $39/mo",
  "pro-annual": "Pro annual — $190/yr",
  "studio-annual": "Studio annual — $390/yr",
};

export function CheckoutNotice() {
  const [checkout, setCheckout] = useState("");
  const [plan, setPlan] = useState("");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setCheckout(q.get("checkout") || "");
    setPlan(q.get("plan") || "");
  }, []);
  if (!checkout) return null;

  const headline =
    checkout === "signin"
      ? "Sign in to start your plan"
      : checkout === "error"
        ? "Checkout could not start"
        : checkout === "returned"
          ? "Welcome back"
          : "Sign in to start your plan";
  const planName = PLAN_NAMES[plan];
  const body =
    checkout === "signin"
      ? planName
        ? `You were about to start ${planName}. Signing in comes first: with an account we can keep your plan, your saved reports and your subscription together.`
        : "You were about to start a paid plan. Signing in comes first: with an account we can keep your plan, your saved reports and your subscription together."
      : checkout === "error"
        ? "We could not open the payment provider's checkout page. Please try again, or contact us if it keeps failing."
        : checkout === "returned"
          ? "You have come back from the payment provider. Your plan is applied as soon as the payment is confirmed."
          : "Signing in is required before checkout.";

  return (
    <div className="ss-notice" role="status" data-checkout-notice={checkout}>
      <h2>{headline}</h2>
      <p>{body}</p>
      <p>
        <AccountArea />
      </p>
      <p>
        <a href="/pricing/">Back to pricing</a>
      </p>
    </div>
  );
}
