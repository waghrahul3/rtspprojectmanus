import Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";
import { handleStripeWebhook } from "./stripeWebhook";
import type { Request, Response } from "express";

describe("Stripe webhook", () => {
  it("returns the required verification object for a signed test event", async () => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    expect(secret).toMatch(/^whsec_/);
    const payload = JSON.stringify({ id: "evt_test_streamline", object: "event", type: "customer.created", data: { object: { id: "cus_test" } } });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: secret! });
    const status = vi.fn().mockReturnThis();
    const json = vi.fn();
    const response = { status, json } as unknown as Response;
    const request = { headers: { "stripe-signature": signature }, body: Buffer.from(payload) } as unknown as Request;

    await handleStripeWebhook(request, response);

    expect(status).not.toHaveBeenCalled();
    expect(json).toHaveBeenCalledWith({ verified: true });
  });
});
