import { describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  canManageCameras: vi.fn((role: string) => role !== "viewer"),
  getCameraAccess: vi.fn(),
  getCatalogPlanByKey: vi.fn(),
  getCameraForUser: vi.fn(),
  getOrCreateSubscription: vi.fn(),
  listCamerasForUser: vi.fn(),
  setCameraStreamState: vi.fn(),
}));

vi.mock("./db", () => ({
  ...db,
  createCameraForOrganization: vi.fn(),
  createCameraForUser: vi.fn(),
  archiveCatalogPlan: vi.fn(),
  createCatalogPlan: vi.fn(),
  createOrganizationForUser: vi.fn(),
  deleteCameraById: vi.fn(),
  deleteCameraForUser: vi.fn(),
  getAdminOverview: vi.fn(),
  getOrganizationAccess: vi.fn(),
  getOrCreateSubscription: db.getOrCreateSubscription,
  getStreamSessionForCamera: vi.fn(),
  getUserByEmail: vi.fn(),
  getUsageSummary: vi.fn(),
  listAdminAccounts: vi.fn(),
  listAdminCameras: vi.fn(),
  listCatalogPlans: vi.fn(),
  listCamerasForOrganization: vi.fn(),
  listCamerasForUser: db.listCamerasForUser,
  listOrganizationMembers: vi.fn(),
  listOrganizationsForUser: vi.fn(),
  logActivity: vi.fn(),
  recordUsageStart: vi.fn(),
  removeOrganizationMember: vi.fn(),
  saveStreamSession: vi.fn(),
  updateCameraById: vi.fn(),
  updateCatalogPlan: vi.fn(),
  updateOrganizationMemberRole: vi.fn(),
  updateCameraForUser: vi.fn(),
  upsertOrganizationMember: vi.fn(),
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
    db.getCameraAccess.mockResolvedValueOnce({ camera: { id: 12, userId: 42, organizationId: null, name: "Dock", rtspUrl: "rtsp://camera.local/live", status: "idle" }, role: "owner", organization: null });
    const caller = appRouter.createCaller(context);
    await expect(caller.camera.start({ id: 12 })).resolves.toEqual({ status: "error", error: "Dedicated media service is not configured", manifestUrl: null });
    expect(db.setCameraStreamState).toHaveBeenCalledWith(12, 42, "error", "Dedicated media service is not configured");
  });

  it("uses the catalog-mapped allowance rather than a fixed plan limit when evaluating a camera start", async () => {
    db.getCameraAccess.mockResolvedValueOnce({ camera: { id: 44, userId: 42, organizationId: null, name: "Warehouse", rtspUrl: "rtsp://camera.local/live", status: "idle" }, role: "owner", organization: null });
    db.getOrCreateSubscription.mockResolvedValueOnce({ planKey: "growth" });
    db.getCatalogPlanByKey.mockResolvedValueOnce({ planKey: "growth", name: "Growth", cameraAllowance: 1 });
    db.listCamerasForUser.mockResolvedValueOnce([{ id: 1, status: "live" }]);
    const media = await import("./mediaGateway");
    vi.mocked(media.isMediaServerConfigured).mockReturnValueOnce(true);
    const caller = appRouter.createCaller(context);
    await expect(caller.camera.start({ id: 44 })).resolves.toEqual({ status: "error", error: "Your Growth plan supports 1 active cameras", manifestUrl: null });
  });
});
