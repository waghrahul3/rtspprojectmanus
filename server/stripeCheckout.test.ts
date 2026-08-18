import Stripe from "stripe";
import { afterEach, describe, expect, it } from "vitest";

let testCustomerId: string | null = null;

afterEach(async () => {
  if (!testCustomerId) return;
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
  await stripe.customers.del(testCustomerId);
  testCustomerId = null;
});

describe("Stripe sandbox Checkout", () => {
  it("creates a subscription Checkout Session against the configured Studio test price", async () => {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    const customer = await stripe.customers.create({ metadata: { automated_test: "streamline" } });
    testCustomerId = customer.id;
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customer.id,
      line_items: [{ price: process.env.STRIPE_PRICE_STUDIO!, quantity: 1 }],
      success_url: "https://example.com/subscription?checkout=success",
      cancel_url: "https://example.com/subscription?checkout=cancelled",
      metadata: { user_id: "999999", plan_key: "studio" },
      subscription_data: { metadata: { user_id: "999999", plan_key: "studio" } },
    });

    expect(session.mode).toBe("subscription");
    expect(session.url).toMatch(/^https:\/\/checkout\.stripe\.com\//);
    expect(session.livemode).toBe(false);
  });
});
