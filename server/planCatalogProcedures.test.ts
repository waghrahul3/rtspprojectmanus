import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

const db = vi.hoisted(() => ({
  archiveCatalogPlan: vi.fn(),
  createCatalogPlan: vi.fn(),
  logActivity: vi.fn(),
  updateCatalogPlan: vi.fn(),
}));
const stripe = vi.hoisted(() => ({ retrievePrice: vi.fn() }));

vi.mock("./db", async importOriginal => ({ ...(await importOriginal<typeof import("./db")>()), ...db }));
vi.mock("./stripe", () => ({ getStripe: () => ({ prices: { retrieve: stripe.retrievePrice } }) }));

import { appRouter } from "./routers";

const adminUser = { id: 77, openId: "catalog-admin", name: "Catalog Admin", email: "admin@example.com", loginMethod: "manus", role: "admin" as const, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() };
const context: TrpcContext = { user: adminUser, req: { protocol: "https", headers: {} } as TrpcContext["req"], res: { clearCookie: () => undefined } as TrpcContext["res"] };
const draft = { planKey: "growth", name: "Growth", description: "For growing camera fleets", cameraAllowance: 10, stripePriceId: "price_growth", monthlyPriceCents: 9900, currency: "usd", featureBullets: ["More cameras"], displayOrder: 40, isVisible: true, isRecommended: false };

describe("hybrid catalog administrator procedures", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stripe.retrievePrice.mockResolvedValue({ id: "price_growth", deleted: false, active: true, recurring: { interval: "month" }, currency: "usd", unit_amount: 9900 });
  });

  it("creates a catalog plan only after the mapped Stripe price validates", async () => {
    db.createCatalogPlan.mockResolvedValue(draft);
    const result = await appRouter.createCaller(context).admin.createPlan(draft);
    expect(stripe.retrievePrice).toHaveBeenCalledWith("price_growth");
    expect(db.createCatalogPlan).toHaveBeenCalledWith(draft);
    expect(result.planKey).toBe("growth");
  });

  it("updates portal content through the same validated Stripe price mapping", async () => {
    db.updateCatalogPlan.mockResolvedValue({ ...draft, description: "Updated growing fleet plan" });
    const result = await appRouter.createCaller(context).admin.updatePlan({ ...draft, description: "Updated growing fleet plan" });
    expect(stripe.retrievePrice).toHaveBeenCalledWith("price_growth");
    expect(db.updateCatalogPlan).toHaveBeenCalledWith("growth", expect.objectContaining({ description: "Updated growing fleet plan" }));
    expect(result.description).toBe("Updated growing fleet plan");
  });

  it("archives through the safe server-side retirement flow", async () => {
    db.archiveCatalogPlan.mockResolvedValue({ ...draft, isVisible: false, isRecommended: false });
    const result = await appRouter.createCaller(context).admin.archivePlan({ planKey: "growth" });
    expect(db.archiveCatalogPlan).toHaveBeenCalledWith("growth");
    expect(db.logActivity).toHaveBeenCalledWith(expect.objectContaining({ eventType: "billing.plan_archived", entityId: "growth" }));
    expect(result.isVisible).toBe(false);
  });
});
