import { describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  getCameraForUser: vi.fn(),
  setCameraStreamState: vi.fn(),
}));

vi.mock("./db", () => ({
  ...db,
  createCameraForUser: vi.fn(),
  deleteCameraForUser: vi.fn(),
  getAdminOverview: vi.fn(),
  getOrCreateSubscription: vi.fn(),
  getStreamSessionForCamera: vi.fn(),
  getUsageSummary: vi.fn(),
  listAdminAccounts: vi.fn(),
  listAdminCameras: vi.fn(),
  listCamerasForUser: vi.fn(),
  logActivity: vi.fn(),
  recordUsageStart: vi.fn(),
  saveStreamSession: vi.fn(),
  updateCameraForUser: vi.fn(),
}));

vi.mock("./mediaGateway", () => ({
  getMediaStream: vi.fn(),
  isMediaServerConfigured: vi.fn(() => false),
  startMediaStream: vi.fn(),
  stopMediaStream: vi.fn(),
}));

import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const user = { id: 42, openId: "owner", name: "Owner", email: "owner@example.com", loginMethod: "manus", role: "user" as const, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() };
const context: TrpcContext = { user, req: { protocol: "https", headers: {} } as TrpcContext["req"], res: { clearCookie: () => undefined } as TrpcContext["res"] };

describe("camera procedures", () => {
  it("does not allow a user to update a camera they do not own", async () => {
    db.getCameraForUser.mockResolvedValueOnce(undefined);
    const caller = appRouter.createCaller(context);
    await expect(caller.camera.update({ id: 903, name: "Other user's camera" })).rejects.toThrow("Camera not found");
  });

  it("persists an exact error state when a user starts a camera before a media server is configured", async () => {
    db.getCameraForUser.mockResolvedValueOnce({ id: 12, userId: 42, name: "Dock", rtspUrl: "rtsp://camera.local/live", status: "idle" });
    const caller = appRouter.createCaller(context);
    await expect(caller.camera.start({ id: 12 })).resolves.toEqual({ status: "error", error: "Dedicated media service is not configured", manifestUrl: null });
    expect(db.setCameraStreamState).toHaveBeenCalledWith(12, 42, "error", "Dedicated media service is not configured");
  });
});
