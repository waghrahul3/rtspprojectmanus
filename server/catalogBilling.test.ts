import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

const db = vi.hoisted(() => ({
  getCatalogPlanByKey: vi.fn(),
  getOrCreateSubscription: vi.fn(),
  getUsageSummary: vi.fn(),
  listCatalogPlans: vi.fn(),
  logActivity: vi.fn(),
  setStripeCustomerForUser: vi.fn(),
}));
const stripe = vi.hoisted(() => ({
  createSession: vi.fn(),
  createCustomer: vi.fn(),
}));

vi.mock("./db", async importOriginal => ({ ...(await importOriginal<typeof import("./db")>()), ...db }));
vi.mock("./stripe", async importOriginal => ({ ...(await importOriginal<typeof import("./stripe")>()), getStripe: () => ({ customers: { create: stripe.createCustomer }, checkout: { sessions: { create: stripe.createSession } }, prices: { retrieve: vi.fn() } }) }));

import { appRouter } from "./routers";

const user = { id: 61, openId: "billing-owner", name: "Billing Owner", email: "billing@example.com", loginMethod: "manus", role: "user" as const, stripeCustomerId: "cus_existing", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() };
const context: TrpcContext = { user, req: { protocol: "https", headers: { origin: "https://app.example.com" } } as TrpcContext["req"], res: { clearCookie: () => undefined } as TrpcContext["res"] };
const growth = { planKey: "growth", name: "Growth", description: "Growing fleets", cameraAllowance: 10, stripePriceId: "price_growth", monthlyPriceCents: 9900, currency: "usd", featureBullets: ["More cameras"], displayOrder: 40, isVisible: true, isRecommended: false };

describe("catalog-backed billing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.getCatalogPlanByKey.mockResolvedValue(growth);
    db.getOrCreateSubscription.mockResolvedValue({ planKey: "growth" });
    db.getUsageSummary.mockResolvedValue({ activeStreamMinutes: 0, streamStarts: 0 });
    db.listCatalogPlans.mockResolvedValue([growth]);
    stripe.createSession.mockResolvedValue({ id: "cs_catalog", url: "https://checkout.stripe.test/catalog" });
  });

  it("returns the selected catalog plan in the subscription summary", async () => {
    const result = await appRouter.createCaller(context).billing.summary();
    expect(db.getCatalogPlanByKey).toHaveBeenCalledWith("growth");
    expect(result.currentPlan).toMatchObject({ planKey: "growth", cameraAllowance: 10 });
    expect(result.plans).toEqual([growth]);
  });

  it("uses the selected catalog Stripe Price ID when creating Checkout", async () => {
    const result = await appRouter.createCaller(context).billing.createCheckout({ planKey: "growth" });
    expect(stripe.createSession).toHaveBeenCalledWith(expect.objectContaining({ line_items: [{ price: "price_growth", quantity: 1 }], metadata: expect.objectContaining({ plan_key: "growth" }) }));
    expect(result.url).toBe("https://checkout.stripe.test/catalog");
  });
});
