import { TRPCError } from "@trpc/server";
import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function context(user: TrpcContext["user"]): TrpcContext {
  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => undefined } as TrpcContext["res"],
  };
}

const regularUser = {
  id: 77,
  openId: "regular-user",
  name: "Regular User",
  email: "regular@example.com",
  loginMethod: "manus",
  role: "user" as const,
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
};

describe("camera platform authorization", () => {
  it("rejects unauthenticated camera reads before reaching storage", async () => {
    const caller = appRouter.createCaller(context(null));
    await expect(caller.camera.list()).rejects.toMatchObject<Partial<TRPCError>>({ code: "UNAUTHORIZED" });
  });

  it("rejects non-administrators before platform data is queried", async () => {
    const caller = appRouter.createCaller(context(regularUser));
    await expect(caller.admin.overview()).rejects.toMatchObject<Partial<TRPCError>>({ code: "FORBIDDEN" });
    await expect(caller.admin.embedAnalytics()).rejects.toMatchObject<Partial<TRPCError>>({ code: "FORBIDDEN" });
    await expect(caller.admin.plans()).rejects.toMatchObject<Partial<TRPCError>>({ code: "FORBIDDEN" });
    await expect(caller.admin.createPlan({ planKey: "growth", name: "Growth", description: "A team plan for additional capacity", cameraAllowance: 10, stripePriceId: null, monthlyPriceCents: 9900, currency: "usd", featureBullets: ["More cameras"], displayOrder: 40, isVisible: true, isRecommended: false })).rejects.toMatchObject<Partial<TRPCError>>({ code: "FORBIDDEN" });
    await expect(caller.admin.archivePlan({ planKey: "growth" })).rejects.toMatchObject<Partial<TRPCError>>({ code: "FORBIDDEN" });
  });

  it("accepts only RTSP-formatted URLs for new camera sources", async () => {
    const caller = appRouter.createCaller(context(regularUser));
    await expect(caller.camera.create({ name: "Gate camera", rtspUrl: "https://example.com/not-a-camera" })).rejects.toThrow("Enter an rtsp:// or rtsps:// camera URL");
  });
});
