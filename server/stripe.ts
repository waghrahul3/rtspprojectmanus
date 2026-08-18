import Stripe from "stripe";
import { products } from "./products";

let stripeClient: Stripe | null = null;

export function isStripeBillingEnabled() {
  return Boolean(process.env.STRIPE_SECRET_KEY?.startsWith("sk_") && Object.values(products).every(product => product.priceId.startsWith("price_")));
}

export function getStripe() {
  if (!isStripeBillingEnabled()) throw new Error("Stripe billing is not configured");
  if (!stripeClient) stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY!);
  return stripeClient;
}

export function getBillingOrigin(origin: string | undefined) {
  if (!origin || !/^https?:\/\//.test(origin)) throw new Error("A valid browser origin is required for checkout");
  return origin.replace(/\/$/, "");
}
