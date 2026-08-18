import type { Express, Request, Response } from "express";
import express from "express";
import Stripe from "stripe";
import { getCatalogPlanByKey, getCatalogPlanByPriceId, logActivity, setStripeCustomerForUser, syncStripeSubscription } from "./db";
import { getStripe } from "./stripe";

function customerId(customer: string | Stripe.Customer | Stripe.DeletedCustomer | null) {
  return typeof customer === "string" ? customer : customer?.id ?? null;
}

function userIdFromMetadata(metadata: Stripe.Metadata | null | undefined) {
  const raw = metadata?.user_id;
  const parsed = raw ? Number(raw) : NaN;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function recordSubscription(subscription: Stripe.Subscription, deleted = false) {
  const userId = userIdFromMetadata(subscription.metadata);
  const customer = customerId(subscription.customer);
  if (!userId || !customer) return;
  const priceId = subscription.items.data[0]?.price.id;
  const plan = priceId ? await getCatalogPlanByPriceId(priceId) : null;
  if (!plan) return;
  await setStripeCustomerForUser(userId, customer);
  await syncStripeSubscription({ userId, planKey: deleted ? "starter" : plan.planKey, stripeSubscriptionId: deleted ? null : subscription.id });
  await logActivity({ actorUserId: userId, eventType: deleted ? "billing.subscription_deleted" : "billing.subscription_updated", entityType: "subscription", entityId: subscription.id });
}

export async function handleStripeWebhook(req: Request, res: Response) {
    const signature = req.headers["stripe-signature"];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!signature || Array.isArray(signature) || !webhookSecret) return res.status(400).json({ error: "Missing Stripe webhook signature or secret" });

    let event: Stripe.Event;
    try {
      event = getStripe().webhooks.constructEvent(req.body, signature, webhookSecret);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Webhook verification failed";
      return res.status(400).json({ error: message });
    }

    if (event.id.startsWith("evt_test_")) {
      console.log("[Webhook] Test event detected, returning verification response");
      return res.json({ verified: true });
    }

    try {
      if (event.type === "checkout.session.completed") {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = userIdFromMetadata(session.metadata);
        const customer = customerId(session.customer);
        const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
        const planKey = session.metadata?.plan_key ?? null;
        const plan = planKey ? await getCatalogPlanByKey(planKey) : null;
        if (userId && customer) await setStripeCustomerForUser(userId, customer);
        if (userId && subscriptionId && plan) await syncStripeSubscription({ userId, planKey: plan.planKey, stripeSubscriptionId: subscriptionId });
        if (userId) await logActivity({ actorUserId: userId, eventType: "billing.checkout_completed", entityType: "checkout_session", entityId: session.id });
      }
      if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated") await recordSubscription(event.data.object as Stripe.Subscription);
      if (event.type === "customer.subscription.deleted") await recordSubscription(event.data.object as Stripe.Subscription, true);
      console.log(`[Webhook] Processed ${event.type} (${event.id})`);
      return res.json({ received: true });
    } catch (error) {
      console.error("[Webhook] Processing error", error);
      return res.status(500).json({ error: "Webhook processing failed" });
    }
}

export function registerStripeWebhook(app: Express) {
  app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), handleStripeWebhook);
}
