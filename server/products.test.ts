import { describe, expect, it } from "vitest";
import { getPlanKeyForPriceId, getPriceId, planKeys } from "./products";
import { isStripeBillingEnabled } from "./stripe";

describe("Stripe plan catalog", () => {
  it("maps each supported plan to a configured recurring Stripe price", () => {
    expect(planKeys).toEqual(["starter", "studio", "scale"]);
    for (const planKey of planKeys) {
      const priceId = getPriceId(planKey);
      expect(priceId).toMatch(/^price_/);
      expect(getPlanKeyForPriceId(priceId)).toBe(planKey);
    }
  });

  it("enables billing only when the Stripe key and every plan price are configured", () => {
    expect(isStripeBillingEnabled()).toBe(true);
  });
});
