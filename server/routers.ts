import { COOKIE_NAME } from "@shared/const";
import { randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  canManageCameras,
  archiveCatalogPlan,
  createCatalogPlan,
  createCameraForOrganization,
  createCameraForUser,
  createOrganizationForUser,
  deleteCameraById,
  deleteCameraForUser,
  getCameraAccess,
  getCatalogPlanByKey,
  getEmbedViewAnalytics,
  getEmbedViewAnalyticsForOrganization,
  getAdminOverview,
  getCameraForUser,
  getOrganizationAccess,
  getOrCreateSubscription,
  getStreamSessionForCamera,
  getUserByEmail,
  getUsageSummary,
  listCatalogPlans,
  listAdminAccounts,
  listAdminCameras,
  listCamerasForOrganization,
  listCamerasForUser,
  listOrganizationMembers,
  listOrganizationsForUser,
  logActivity,
  recordUsageStart,
  recordEmbedView,
  removeOrganizationMember,
  saveStreamSession,
  setCameraStreamState,
  setStripeCustomerForUser,
  updateCameraById,
  updateCatalogPlan,
  updateOrganizationMemberRole,
  updateOrganizationBranding,
  updateCameraForUser,
  upsertOrganizationMember,
} from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { getMediaStream, isMediaServerConfigured, startMediaStream, stopMediaStream } from "./mediaGateway";
import { getStartEligibility } from "./streamPolicy";
import { getBillingOrigin, getStripe, isStripeBillingEnabled } from "./stripe";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";

const cameraInput = z.object({
  name: z.string().trim().min(2).max(120),
  rtspUrl: z.string().trim().max(2048).refine(value => value.startsWith("rtsp://") || value.startsWith("rtsps://"), "Enter an rtsp:// or rtsps:// camera URL"),
});

const organizationIdInput = z.object({ organizationId: z.number().int().positive() });
const analyticsRangeInput = organizationIdInput.extend({ from: z.number().int().nonnegative(), to: z.number().int().positive() })
  .refine(input => input.from < input.to, "Choose an end date after the start date")
  .refine(input => input.to - input.from <= 366 * 86_400_000, "Choose a date range of 366 days or fewer");
const memberRoleInput = z.enum(["manager", "operator", "viewer"]);
const embedViewInput = z.object({ id: z.number().int().positive(), theme: z.enum(["streamline", "midnight", "aurora", "ivory"]), preset: z.enum(["responsive", "wall", "mobile"]), showControls: z.boolean() });
const hexColorInput = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hex color such as #14b8a6").nullable().optional();
const planKeyInput = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9-]{1,63}$/, "Use lowercase letters, numbers, and hyphens for the plan key");
const planCatalogFields = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(8).max(1000),
  cameraAllowance: z.number().int().min(1).max(10_000),
  stripePriceId: z.string().trim().regex(/^price_[A-Za-z0-9]+$/, "Enter a Stripe Price ID beginning with price_").nullable(),
  monthlyPriceCents: z.number().int().min(50).max(10_000_000),
  currency: z.string().trim().toLowerCase().regex(/^[a-z]{3}$/),
  featureBullets: z.array(z.string().trim().min(2).max(180)).min(1).max(12),
  displayOrder: z.number().int().min(0).max(10_000),
  isVisible: z.boolean(),
  isRecommended: z.boolean(),
});
const planCatalogCreateInput = planCatalogFields.extend({ planKey: planKeyInput });

async function validateStripePriceMapping(input: z.infer<typeof planCatalogFields>) {
  if (!input.stripePriceId) return;
  const price = await getStripe().prices.retrieve(input.stripePriceId);
  if (price.deleted || !price.active || price.recurring?.interval !== "month") throw new Error("Map plans only to an active monthly Stripe Price");
  if (price.currency !== input.currency || price.unit_amount !== input.monthlyPriceCents) throw new Error("The Stripe Price currency or amount does not match this plan");
}
const logoUrlInput = z.string().url().max(2048).nullable().optional().refine(value => {
  if (value == null) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}, "Logo URL must use HTTPS");

function mediaId(cameraId: number, userId: number) {
  return `cam_${cameraId}_${userId}`;
}

async function requireOrganizationAccess(organizationId: number, userId: number) {
  const organization = await getOrganizationAccess(organizationId, userId);
  if (!organization) throw new Error("Organization not found or access denied");
  return organization;
}

async function requireCameraAccess(cameraId: number, userId: number, requiresManage = false) {
  const access = await getCameraAccess(cameraId, userId);
  if (!access) throw new TRPCError({ code: "NOT_FOUND", message: "Camera not found" });
  if (requiresManage && !canManageCameras(access.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Your organization role can view this camera but cannot manage it" });
  return access;
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  camera: router({
    list: protectedProcedure.input(z.object({ organizationId: z.number().int().positive().optional() }).optional()).query(async ({ ctx, input }) => {
      const organization = input?.organizationId ? await requireOrganizationAccess(input.organizationId, ctx.user.id) : null;
      const cameras = organization ? await listCamerasForOrganization(organization.id) : await listCamerasForUser(ctx.user.id);
      if (!isMediaServerConfigured()) return cameras;
      await Promise.all(cameras.filter(camera => camera.status === "connecting" || camera.status === "live").map(async camera => {
        const session = await getStreamSessionForCamera(camera.id);
        if (!session) return;
        try {
          const stream = await getMediaStream(session.mediaStreamId);
          await saveStreamSession({ cameraId: camera.id, userId: session.userId, mediaStreamId: session.mediaStreamId, playbackToken: session.playbackToken, status: stream.status, manifestUrl: stream.manifestUrl, error: stream.error, startedAt: stream.startedAt });
          await setCameraStreamState(camera.id, session.userId, stream.status, stream.error);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Unable to read stream status";
          await setCameraStreamState(camera.id, session.userId, "error", message);
        }
      }));
      return organization ? listCamerasForOrganization(organization.id) : listCamerasForUser(ctx.user.id);
    }),
    create: protectedProcedure.input(cameraInput.extend({ organizationId: z.number().int().positive().optional() })).mutation(async ({ ctx, input }) => {
      const organization = input.organizationId ? await requireOrganizationAccess(input.organizationId, ctx.user.id) : null;
      if (organization && !canManageCameras(organization.role)) throw new Error("Your organization role can view this fleet but cannot add cameras");
      const camera = organization ? await createCameraForOrganization(organization.id, organization.ownerUserId, input.name, input.rtspUrl) : await createCameraForUser(ctx.user.id, input.name, input.rtspUrl);
      await logActivity({ actorUserId: ctx.user.id, eventType: "camera.created", entityType: "camera", entityId: String(camera.id), metadata: organization ? { organizationId: organization.id } : undefined });
      return camera;
    }),
    update: protectedProcedure.input(cameraInput.partial().extend({ id: z.number().int().positive() }).refine(value => Boolean(value.name || value.rtspUrl), "Provide a value to update")).mutation(async ({ ctx, input }) => {
      const { camera } = await requireCameraAccess(input.id, ctx.user.id, true);
      if (camera.status !== "idle" && input.rtspUrl && input.rtspUrl !== camera.rtspUrl) throw new Error("Stop the stream before changing its RTSP URL");
      await updateCameraById(input.id, { name: input.name, rtspUrl: input.rtspUrl });
      const updated = { id: camera.id, name: input.name ?? camera.name, status: camera.status, updatedAt: Date.now() };
      await logActivity({ actorUserId: ctx.user.id, eventType: "camera.updated", entityType: "camera", entityId: String(input.id) });
      return updated;
    }),
    remove: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const { camera } = await requireCameraAccess(input.id, ctx.user.id, true);
      if (isMediaServerConfigured() && camera.status !== "idle") await stopMediaStream(mediaId(camera.id, camera.userId));
      await deleteCameraById(input.id);
      await logActivity({ actorUserId: ctx.user.id, eventType: "camera.deleted", entityType: "camera", entityId: String(input.id) });
      return { success: true } as const;
    }),
    start: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const { camera } = await requireCameraAccess(input.id, ctx.user.id, true);
      if (!isMediaServerConfigured()) {
        const message = "Dedicated media service is not configured";
        await setCameraStreamState(camera.id, camera.userId, "error", message);
        return { status: "error" as const, error: message, manifestUrl: null };
      }
      const plan = await getOrCreateSubscription(camera.userId);
      const catalogPlan = await getCatalogPlanByKey(plan.planKey);
      if (!catalogPlan) throw new Error("The assigned subscription plan is not configured");
      const cameras = camera.organizationId ? await listCamerasForOrganization(camera.organizationId) : await listCamerasForUser(camera.userId);
      const activeCount = cameras.filter(item => item.status === "connecting" || item.status === "live").length;
      const eligibility = getStartEligibility({ currentStatus: camera.status, activeStreams: activeCount, activeLimit: catalogPlan.cameraAllowance });
      if (eligibility.reason === "already_active") {
        const existing = await getStreamSessionForCamera(camera.id, ctx.user.id);
        return { status: camera.status, error: null, manifestUrl: existing?.manifestUrl ?? null };
      }
      if (eligibility.reason === "limit_reached") {
        const message = `Your ${catalogPlan.name} plan supports ${catalogPlan.cameraAllowance} active cameras`;
        await setCameraStreamState(camera.id, camera.userId, "error", message);
        return { status: "error" as const, error: message, manifestUrl: null };
      }
      const existing = await getStreamSessionForCamera(camera.id);
      const playbackToken = existing?.playbackToken ?? randomBytes(32).toString("base64url");
      const id = mediaId(camera.id, camera.userId);
      await saveStreamSession({ cameraId: camera.id, userId: camera.userId, mediaStreamId: id, playbackToken, status: "connecting", startedAt: Date.now() });
      await setCameraStreamState(camera.id, camera.userId, "connecting");
      try {
        const stream = await startMediaStream({ id, sourceUrl: camera.rtspUrl, playbackToken });
        await saveStreamSession({ cameraId: camera.id, userId: ctx.user.id, mediaStreamId: id, playbackToken, status: stream.status, manifestUrl: stream.manifestUrl, error: stream.error, startedAt: stream.startedAt });
        await setCameraStreamState(camera.id, camera.userId, stream.status, stream.error);
        await recordUsageStart(camera.userId);
        await logActivity({ actorUserId: ctx.user.id, eventType: "stream.start_requested", entityType: "camera", entityId: String(camera.id) });
        return stream;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to start stream";
        await saveStreamSession({ cameraId: camera.id, userId: camera.userId, mediaStreamId: id, playbackToken, status: "error", error: message });
        await setCameraStreamState(camera.id, camera.userId, "error", message);
        throw new Error(message);
      }
    }),
    stop: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const { camera } = await requireCameraAccess(input.id, ctx.user.id, true);
      const existing = await getStreamSessionForCamera(camera.id);
      const id = existing?.mediaStreamId ?? mediaId(camera.id, camera.userId);
      if (isMediaServerConfigured()) await stopMediaStream(id);
      await saveStreamSession({ cameraId: camera.id, userId: camera.userId, mediaStreamId: id, playbackToken: existing?.playbackToken ?? randomBytes(32).toString("base64url"), status: "idle", error: null, manifestUrl: null, startedAt: null });
      await setCameraStreamState(camera.id, camera.userId, "idle");
      await logActivity({ actorUserId: ctx.user.id, eventType: "stream.stopped", entityType: "camera", entityId: String(camera.id) });
      return { status: "idle" as const };
    }),
    status: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const { camera } = await requireCameraAccess(input.id, ctx.user.id);
      const existing = await getStreamSessionForCamera(camera.id);
      if (!existing || !isMediaServerConfigured() || existing.status === "idle") return { status: camera.status, manifestUrl: existing?.manifestUrl ?? null, error: camera.lastError };
      try {
        const stream = await getMediaStream(existing.mediaStreamId);
        await saveStreamSession({ cameraId: camera.id, userId: camera.userId, mediaStreamId: existing.mediaStreamId, playbackToken: existing.playbackToken, status: stream.status, manifestUrl: stream.manifestUrl, error: stream.error, startedAt: stream.startedAt });
        await setCameraStreamState(camera.id, camera.userId, stream.status, stream.error);
        return stream;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to read stream status";
        await setCameraStreamState(camera.id, camera.userId, "error", message);
        return { status: "error" as const, manifestUrl: null, error: message };
      }
    }),
    embed: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const access = await getCameraAccess(input.id, ctx.user.id);
      if (!access) return { authorized: false as const };
      const { camera, role, organization } = access;
      const session = await getStreamSessionForCamera(camera.id);
      return {
        authorized: true as const,
        camera: { id: camera.id, name: camera.name, organizationId: camera.organizationId },
        organization: organization ? { id: organization.id, name: organization.name, role, branding: { logoUrl: organization.logoUrl ?? null, brandPrimary: organization.brandPrimary ?? null, brandAccent: organization.brandAccent ?? null } } : null,
        status: session?.status ?? camera.status,
        manifestUrl: session?.status === "live" ? session.manifestUrl : null,
        error: session?.error ?? camera.lastError,
      };
    }),
    recordEmbedView: protectedProcedure.input(embedViewInput).mutation(async ({ ctx, input }) => {
      const { camera } = await requireCameraAccess(input.id, ctx.user.id);
      const embedVariant = `theme:${input.theme}|preset:${input.preset}|controls:${input.showControls ? "shown" : "hidden"}`;
      await recordEmbedView({ cameraId: camera.id, organizationId: camera.organizationId, viewerUserId: ctx.user.id, embedVariant });
      return { success: true } as const;
    }),
  }),
  organization: router({
    list: protectedProcedure.query(({ ctx }) => listOrganizationsForUser(ctx.user.id)),
    create: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(120) })).mutation(async ({ ctx, input }) => {
      const organization = await createOrganizationForUser(ctx.user.id, input.name);
      await logActivity({ actorUserId: ctx.user.id, eventType: "organization.created", entityType: "organization", entityId: String(organization.id) });
      return organization;
    }),
    members: protectedProcedure.input(organizationIdInput).query(async ({ ctx, input }) => {
      await requireOrganizationAccess(input.organizationId, ctx.user.id);
      return listOrganizationMembers(input.organizationId);
    }),
    addMember: protectedProcedure.input(organizationIdInput.extend({ email: z.string().trim().email(), role: memberRoleInput })).mutation(async ({ ctx, input }) => {
      const organization = await requireOrganizationAccess(input.organizationId, ctx.user.id);
      if (organization.role !== "owner") throw new Error("Only the organization owner can manage team members");
      const user = await getUserByEmail(input.email);
      if (!user) throw new Error("This person must sign in to Streamline before they can be added to a team");
      await upsertOrganizationMember(organization.id, user.id, input.role);
      await logActivity({ actorUserId: ctx.user.id, eventType: "organization.member_upserted", entityType: "organization", entityId: String(organization.id), metadata: { role: input.role } });
      return { success: true } as const;
    }),
    updateMemberRole: protectedProcedure.input(organizationIdInput.extend({ userId: z.number().int().positive(), role: memberRoleInput })).mutation(async ({ ctx, input }) => {
      const organization = await requireOrganizationAccess(input.organizationId, ctx.user.id);
      if (organization.role !== "owner") throw new Error("Only the organization owner can manage team members");
      if (input.userId === organization.ownerUserId) throw new Error("The organization owner role cannot be changed here");
      await updateOrganizationMemberRole(organization.id, input.userId, input.role);
      await logActivity({ actorUserId: ctx.user.id, eventType: "organization.member_role_updated", entityType: "organization", entityId: String(organization.id), metadata: { role: input.role } });
      return { success: true } as const;
    }),
    removeMember: protectedProcedure.input(organizationIdInput.extend({ userId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const organization = await requireOrganizationAccess(input.organizationId, ctx.user.id);
      if (organization.role !== "owner") throw new Error("Only the organization owner can manage team members");
      if (input.userId === organization.ownerUserId) throw new Error("Transfer ownership before removing the organization owner");
      await removeOrganizationMember(organization.id, input.userId);
      await logActivity({ actorUserId: ctx.user.id, eventType: "organization.member_removed", entityType: "organization", entityId: String(organization.id) });
      return { success: true } as const;
    }),
    updateBranding: protectedProcedure.input(organizationIdInput.extend({ logoUrl: logoUrlInput, brandPrimary: hexColorInput, brandAccent: hexColorInput })).mutation(async ({ ctx, input }) => {
      const organization = await requireOrganizationAccess(input.organizationId, ctx.user.id);
      if (organization.role !== "owner") throw new Error("Only the organization owner can update embed branding");
      await updateOrganizationBranding(organization.id, { logoUrl: input.logoUrl, brandPrimary: input.brandPrimary?.toUpperCase(), brandAccent: input.brandAccent?.toUpperCase() });
      await logActivity({ actorUserId: ctx.user.id, eventType: "organization.branding_updated", entityType: "organization", entityId: String(organization.id), metadata: { hasLogo: Boolean(input.logoUrl), hasPrimary: Boolean(input.brandPrimary), hasAccent: Boolean(input.brandAccent) } });
      return { success: true } as const;
    }),
    embedAnalytics: protectedProcedure.input(analyticsRangeInput).query(async ({ ctx, input }) => {
      const organization = await requireOrganizationAccess(input.organizationId, ctx.user.id);
      if (organization.role !== "owner") throw new Error("Only the organization owner can view fleet embed analytics");
      return getEmbedViewAnalyticsForOrganization(organization.id, { from: input.from, to: input.to });
    }),
  }),
  billing: router({
    summary: protectedProcedure.query(async ({ ctx }) => {
      const [subscription, usage, plans] = await Promise.all([getOrCreateSubscription(ctx.user.id), getUsageSummary(ctx.user.id), listCatalogPlans(true)]);
      const currentPlan = await getCatalogPlanByKey(subscription.planKey);
      return { subscription, currentPlan, plans, usage, billingEnabled: isStripeBillingEnabled() };
    }),
    createCheckout: protectedProcedure.input(z.object({ planKey: planKeyInput })).mutation(async ({ ctx, input }) => {
      const selectedPlan = await getCatalogPlanByKey(input.planKey);
      if (!selectedPlan || !selectedPlan.isVisible) throw new Error("This subscription plan is unavailable");
      if (!selectedPlan.stripePriceId?.startsWith("price_")) throw new Error("This plan does not yet have a Stripe price mapping");
      const stripe = getStripe();
      const origin = getBillingOrigin(ctx.req.headers.origin);
      let customerId = ctx.user.stripeCustomerId;
      if (!customerId) {
        const customer = await stripe.customers.create({ email: ctx.user.email ?? undefined, name: ctx.user.name ?? undefined, metadata: { user_id: String(ctx.user.id), customer_email: ctx.user.email ?? "", customer_name: ctx.user.name ?? "" } });
        customerId = customer.id;
        await setStripeCustomerForUser(ctx.user.id, customerId);
      }
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        client_reference_id: String(ctx.user.id),
        line_items: [{ price: selectedPlan.stripePriceId, quantity: 1 }],
        allow_promotion_codes: true,
        metadata: { user_id: String(ctx.user.id), customer_email: ctx.user.email ?? "", customer_name: ctx.user.name ?? "", plan_key: input.planKey },
        subscription_data: { metadata: { user_id: String(ctx.user.id), plan_key: input.planKey } },
        success_url: `${origin}/subscription?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/subscription?checkout=cancelled`,
      });
      if (!session.url) throw new Error("Stripe did not return a checkout URL");
      await logActivity({ actorUserId: ctx.user.id, eventType: "billing.checkout_created", entityType: "checkout_session", entityId: session.id });
      return { url: session.url };
    }),
    createPortal: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user.stripeCustomerId) throw new Error("Complete checkout before managing billing");
      const session = await getStripe().billingPortal.sessions.create({ customer: ctx.user.stripeCustomerId, return_url: `${getBillingOrigin(ctx.req.headers.origin)}/subscription` });
      return { url: session.url };
    }),
  }),
  admin: router({
    overview: adminProcedure.query(() => getAdminOverview()),
    cameras: adminProcedure.query(() => listAdminCameras()),
    accounts: adminProcedure.query(() => listAdminAccounts()),
    embedAnalytics: adminProcedure.query(() => getEmbedViewAnalytics()),
    plans: adminProcedure.query(() => listCatalogPlans(false)),
    createPlan: adminProcedure.input(planCatalogCreateInput).mutation(async ({ ctx, input }) => {
      await validateStripePriceMapping(input);
      const plan = await createCatalogPlan(input);
      await logActivity({ actorUserId: ctx.user.id, eventType: "billing.plan_created", entityType: "subscription_plan", entityId: plan.planKey, metadata: { stripePriceMapped: Boolean(plan.stripePriceId), allowance: plan.cameraAllowance } });
      return plan;
    }),
    updatePlan: adminProcedure.input(planCatalogFields.extend({ planKey: planKeyInput })).mutation(async ({ ctx, input }) => {
      const { planKey, ...fields } = input;
      await validateStripePriceMapping(fields);
      const plan = await updateCatalogPlan(planKey, fields);
      await logActivity({ actorUserId: ctx.user.id, eventType: "billing.plan_updated", entityType: "subscription_plan", entityId: plan.planKey, metadata: { stripePriceMapped: Boolean(plan.stripePriceId), allowance: plan.cameraAllowance, visible: plan.isVisible } });
      return plan;
    }),
    archivePlan: adminProcedure.input(z.object({ planKey: planKeyInput })).mutation(async ({ ctx, input }) => {
      const plan = await archiveCatalogPlan(input.planKey);
      await logActivity({ actorUserId: ctx.user.id, eventType: "billing.plan_archived", entityType: "subscription_plan", entityId: input.planKey });
      return plan;
    }),
  }),
});

export type AppRouter = typeof appRouter;
