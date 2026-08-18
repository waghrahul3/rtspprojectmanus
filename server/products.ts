export const planKeys = ["starter", "studio", "scale"] as const;
export type PlanKey = (typeof planKeys)[number];

export const products: Record<PlanKey, { name: string; priceId: string }> = {
  starter: { name: "Starter", priceId: process.env.STRIPE_PRICE_STARTER ?? "" },
  studio: { name: "Studio", priceId: process.env.STRIPE_PRICE_STUDIO ?? "" },
  scale: { name: "Scale", priceId: process.env.STRIPE_PRICE_SCALE ?? "" },
};

export function getPriceId(planKey: PlanKey) {
  const priceId = products[planKey].priceId;
  if (!priceId.startsWith("price_")) throw new Error(`Stripe price for ${planKey} is not configured`);
  return priceId;
}

export function getPlanKeyForPriceId(priceId: string): PlanKey | null {
  return planKeys.find(planKey => products[planKey].priceId === priceId) ?? null;
}
