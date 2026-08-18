import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  getCatalogPlanByPriceId: vi.fn(),
  logActivity: vi.fn(),
  setStripeCustomerForUser: vi.fn(),
  syncStripeSubscription: vi.fn(),
}));

vi.mock("./db", () => ({ ...db, getCatalogPlanByKey: vi.fn() }));
vi.mock("./stripe", () => ({ getStripe: vi.fn() }));

import { recordSubscription } from "./stripeWebhook";

describe("Stripe catalog mapping", () => {
  beforeEach(() => vi.clearAllMocks());

  it("maps an incoming Stripe subscription price to the matching hybrid catalog entitlement", async () => {
    db.getCatalogPlanByPriceId.mockResolvedValueOnce({ planKey: "growth", cameraAllowance: 10 });
    const subscription = {
      id: "sub_catalog_test",
      customer: "cus_catalog_test",
      metadata: { user_id: "42" },
      items: { data: [{ price: { id: "price_growth" } }] },
    } as never;

    await recordSubscription(subscription);

    expect(db.getCatalogPlanByPriceId).toHaveBeenCalledWith("price_growth");
    expect(db.syncStripeSubscription).toHaveBeenCalledWith({ userId: 42, planKey: "growth", stripeSubscriptionId: "sub_catalog_test" });
  });

  it("does not assign an entitlement when Stripe sends an unmapped price", async () => {
    db.getCatalogPlanByPriceId.mockResolvedValueOnce(null);
    const subscription = {
      id: "sub_unmapped_test",
      customer: "cus_catalog_test",
      metadata: { user_id: "42" },
      items: { data: [{ price: { id: "price_unknown" } }] },
    } as never;

    await recordSubscription(subscription);

    expect(db.syncStripeSubscription).not.toHaveBeenCalled();
  });
});
