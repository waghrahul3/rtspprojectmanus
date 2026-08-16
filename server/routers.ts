import { COOKIE_NAME } from "@shared/const";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  createCameraForUser,
  deleteCameraForUser,
  getAdminOverview,
  getCameraForUser,
  getOrCreateSubscription,
  getStreamSessionForCamera,
  getUsageSummary,
  listAdminAccounts,
  listAdminCameras,
  listCamerasForUser,
  logActivity,
  recordUsageStart,
  saveStreamSession,
  setCameraStreamState,
  updateCameraForUser,
} from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { getMediaStream, isMediaServerConfigured, startMediaStream, stopMediaStream } from "./mediaGateway";
import { getStartEligibility, planLimits } from "./streamPolicy";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";

const cameraInput = z.object({
  name: z.string().trim().min(2).max(120),
  rtspUrl: z.string().trim().max(2048).refine(value => value.startsWith("rtsp://") || value.startsWith("rtsps://"), "Enter an rtsp:// or rtsps:// camera URL"),
});

function mediaId(cameraId: number, userId: number) {
  return `cam_${cameraId}_${userId}`;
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
    list: protectedProcedure.query(async ({ ctx }) => {
      const cameras = await listCamerasForUser(ctx.user.id);
      if (!isMediaServerConfigured()) return cameras;
      await Promise.all(cameras.filter(camera => camera.status === "connecting" || camera.status === "live").map(async camera => {
        const session = await getStreamSessionForCamera(camera.id, ctx.user.id);
        if (!session) return;
        try {
          const stream = await getMediaStream(session.mediaStreamId);
          await saveStreamSession({ cameraId: camera.id, userId: ctx.user.id, mediaStreamId: session.mediaStreamId, playbackToken: session.playbackToken, status: stream.status, manifestUrl: stream.manifestUrl, error: stream.error, startedAt: stream.startedAt });
          await setCameraStreamState(camera.id, ctx.user.id, stream.status, stream.error);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Unable to read stream status";
          await setCameraStreamState(camera.id, ctx.user.id, "error", message);
        }
      }));
      return listCamerasForUser(ctx.user.id);
    }),
    create: protectedProcedure.input(cameraInput).mutation(async ({ ctx, input }) => {
      const camera = await createCameraForUser(ctx.user.id, input.name, input.rtspUrl);
      await logActivity({ actorUserId: ctx.user.id, eventType: "camera.created", entityType: "camera", entityId: String(camera.id) });
      return camera;
    }),
    update: protectedProcedure.input(cameraInput.partial().extend({ id: z.number().int().positive() }).refine(value => Boolean(value.name || value.rtspUrl), "Provide a value to update")).mutation(async ({ ctx, input }) => {
      const camera = await getCameraForUser(input.id, ctx.user.id);
      if (!camera) throw new Error("Camera not found");
      if (camera.status !== "idle" && input.rtspUrl && input.rtspUrl !== camera.rtspUrl) throw new Error("Stop the stream before changing its RTSP URL");
      const updated = await updateCameraForUser(input.id, ctx.user.id, { name: input.name, rtspUrl: input.rtspUrl });
      await logActivity({ actorUserId: ctx.user.id, eventType: "camera.updated", entityType: "camera", entityId: String(input.id) });
      return updated;
    }),
    remove: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const camera = await getCameraForUser(input.id, ctx.user.id);
      if (!camera) throw new Error("Camera not found");
      if (isMediaServerConfigured() && camera.status !== "idle") await stopMediaStream(mediaId(camera.id, ctx.user.id));
      await deleteCameraForUser(input.id, ctx.user.id);
      await logActivity({ actorUserId: ctx.user.id, eventType: "camera.deleted", entityType: "camera", entityId: String(input.id) });
      return { success: true } as const;
    }),
    start: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const camera = await getCameraForUser(input.id, ctx.user.id);
      if (!camera) throw new Error("Camera not found");
      if (!isMediaServerConfigured()) {
        const message = "Dedicated media service is not configured";
        await setCameraStreamState(camera.id, ctx.user.id, "error", message);
        return { status: "error" as const, error: message, manifestUrl: null };
      }
      const plan = await getOrCreateSubscription(ctx.user.id);
      const cameras = await listCamerasForUser(ctx.user.id);
      const activeCount = cameras.filter(item => item.status === "connecting" || item.status === "live").length;
      const eligibility = getStartEligibility({ currentStatus: camera.status, activeStreams: activeCount, activeLimit: planLimits[plan.planKey] });
      if (eligibility.reason === "already_active") {
        const existing = await getStreamSessionForCamera(camera.id, ctx.user.id);
        return { status: camera.status, error: null, manifestUrl: existing?.manifestUrl ?? null };
      }
      if (eligibility.reason === "limit_reached") {
        const message = `Your ${plan.planKey} plan supports ${planLimits[plan.planKey]} active cameras`;
        await setCameraStreamState(camera.id, ctx.user.id, "error", message);
        return { status: "error" as const, error: message, manifestUrl: null };
      }
      const existing = await getStreamSessionForCamera(camera.id, ctx.user.id);
      const playbackToken = existing?.playbackToken ?? randomBytes(32).toString("base64url");
      const id = mediaId(camera.id, ctx.user.id);
      await saveStreamSession({ cameraId: camera.id, userId: ctx.user.id, mediaStreamId: id, playbackToken, status: "connecting", startedAt: Date.now() });
      await setCameraStreamState(camera.id, ctx.user.id, "connecting");
      try {
        const stream = await startMediaStream({ id, sourceUrl: camera.rtspUrl, playbackToken });
        await saveStreamSession({ cameraId: camera.id, userId: ctx.user.id, mediaStreamId: id, playbackToken, status: stream.status, manifestUrl: stream.manifestUrl, error: stream.error, startedAt: stream.startedAt });
        await setCameraStreamState(camera.id, ctx.user.id, stream.status, stream.error);
        await recordUsageStart(ctx.user.id);
        await logActivity({ actorUserId: ctx.user.id, eventType: "stream.start_requested", entityType: "camera", entityId: String(camera.id) });
        return stream;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to start stream";
        await saveStreamSession({ cameraId: camera.id, userId: ctx.user.id, mediaStreamId: id, playbackToken, status: "error", error: message });
        await setCameraStreamState(camera.id, ctx.user.id, "error", message);
        throw new Error(message);
      }
    }),
    stop: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const camera = await getCameraForUser(input.id, ctx.user.id);
      if (!camera) throw new Error("Camera not found");
      const existing = await getStreamSessionForCamera(camera.id, ctx.user.id);
      const id = existing?.mediaStreamId ?? mediaId(camera.id, ctx.user.id);
      if (isMediaServerConfigured()) await stopMediaStream(id);
      await saveStreamSession({ cameraId: camera.id, userId: ctx.user.id, mediaStreamId: id, playbackToken: existing?.playbackToken ?? randomBytes(32).toString("base64url"), status: "idle", error: null, manifestUrl: null, startedAt: null });
      await setCameraStreamState(camera.id, ctx.user.id, "idle");
      await logActivity({ actorUserId: ctx.user.id, eventType: "stream.stopped", entityType: "camera", entityId: String(camera.id) });
      return { status: "idle" as const };
    }),
    status: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const camera = await getCameraForUser(input.id, ctx.user.id);
      if (!camera) throw new Error("Camera not found");
      const existing = await getStreamSessionForCamera(camera.id, ctx.user.id);
      if (!existing || !isMediaServerConfigured() || existing.status === "idle") return { status: camera.status, manifestUrl: existing?.manifestUrl ?? null, error: camera.lastError };
      try {
        const stream = await getMediaStream(existing.mediaStreamId);
        await saveStreamSession({ cameraId: camera.id, userId: ctx.user.id, mediaStreamId: existing.mediaStreamId, playbackToken: existing.playbackToken, status: stream.status, manifestUrl: stream.manifestUrl, error: stream.error, startedAt: stream.startedAt });
        await setCameraStreamState(camera.id, ctx.user.id, stream.status, stream.error);
        return stream;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to read stream status";
        await setCameraStreamState(camera.id, ctx.user.id, "error", message);
        return { status: "error" as const, manifestUrl: null, error: message };
      }
    }),
  }),
  billing: router({
    summary: protectedProcedure.query(async ({ ctx }) => {
      const [subscription, usage] = await Promise.all([getOrCreateSubscription(ctx.user.id), getUsageSummary(ctx.user.id)]);
      return { subscription, usage, planLimits, billingEnabled: false };
    }),
  }),
  admin: router({
    overview: adminProcedure.query(() => getAdminOverview()),
    cameras: adminProcedure.query(() => listAdminCameras()),
    accounts: adminProcedure.query(() => listAdminAccounts()),
  }),
});

export type AppRouter = typeof appRouter;
