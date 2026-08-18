import Stripe from "stripe";
import { describe, expect, it } from "vitest";

describe("Stripe sandbox credentials", () => {
  it("authenticates with the configured test key and retrieves the Starter test price", async () => {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    const publishableKey = process.env.VITE_STRIPE_PUBLISHABLE_KEY;
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const starterPriceId = process.env.STRIPE_PRICE_STARTER;
    expect(secretKey).toMatch(/^sk_test_/);
    expect(publishableKey).toMatch(/^pk_test_/);
    expect(webhookSecret).toMatch(/^whsec_/);
    expect(starterPriceId).toMatch(/^price_/);

    const stripe = new Stripe(secretKey!);
    const price = await stripe.prices.retrieve(starterPriceId!);

    expect(price.active).toBe(true);
    expect(price.livemode).toBe(false);
    expect(price.recurring?.interval).toBe("month");
  });
});
