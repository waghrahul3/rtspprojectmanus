import { describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  canManageCameras: vi.fn((role: string) => role !== "viewer"),
  createCameraForOrganization: vi.fn(),
  createCameraForUser: vi.fn(),
  createOrganizationForUser: vi.fn(),
  deleteCameraById: vi.fn(),
  deleteCameraForUser: vi.fn(),
  getAdminOverview: vi.fn(),
  getCameraAccess: vi.fn(),
  getEmbedViewAnalytics: vi.fn(),
  getEmbedViewAnalyticsForOrganization: vi.fn(),
  getCameraForUser: vi.fn(),
  getOrganizationAccess: vi.fn(),
  getOrCreateSubscription: vi.fn(),
  getStreamSessionForCamera: vi.fn(),
  getUsageSummary: vi.fn(),
  getUserByEmail: vi.fn(),
  listAdminAccounts: vi.fn(),
  listAdminCameras: vi.fn(),
  listCamerasForOrganization: vi.fn(),
  listCamerasForUser: vi.fn(),
  listOrganizationMembers: vi.fn(),
  listOrganizationsForUser: vi.fn(),
  logActivity: vi.fn(),
  recordUsageStart: vi.fn(),
  recordEmbedView: vi.fn(),
  removeOrganizationMember: vi.fn(),
  saveStreamSession: vi.fn(),
  setCameraStreamState: vi.fn(),
  setStripeCustomerForUser: vi.fn(),
  updateCameraById: vi.fn(),
  updateCameraForUser: vi.fn(),
  updateOrganizationBranding: vi.fn(),
  updateOrganizationMemberRole: vi.fn(),
  upsertOrganizationMember: vi.fn(),
}));

vi.mock("./db", () => db);
vi.mock("./mediaGateway", () => ({ getMediaStream: vi.fn(), isMediaServerConfigured: vi.fn(() => false), startMediaStream: vi.fn(), stopMediaStream: vi.fn() }));

import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function contextFor(id: number): TrpcContext {
  return {
    user: { id, openId: `user-${id}`, name: `User ${id}`, email: `user${id}@example.com`, loginMethod: "manus", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => undefined } as TrpcContext["res"],
  };
}

describe("organization procedures", () => {
  it("allows an owner to add a signed-in user to the team", async () => {
    db.getOrganizationAccess.mockResolvedValueOnce({ id: 7, name: "Northstar", ownerUserId: 1, role: "owner" });
    db.getUserByEmail.mockResolvedValueOnce({ id: 2, name: "Operator", email: "operator@example.com" });
    const caller = appRouter.createCaller(contextFor(1));
    await expect(caller.organization.addMember({ organizationId: 7, email: "operator@example.com", role: "operator" })).resolves.toEqual({ success: true });
    expect(db.upsertOrganizationMember).toHaveBeenCalledWith(7, 2, "operator");
  });

  it("prevents viewers from creating a camera in a shared fleet", async () => {
    db.getOrganizationAccess.mockResolvedValueOnce({ id: 7, name: "Northstar", ownerUserId: 1, role: "viewer" });
    const caller = appRouter.createCaller(contextFor(2));
    await expect(caller.camera.create({ organizationId: 7, name: "Dock", rtspUrl: "rtsp://camera.local/live" })).rejects.toThrow("cannot add cameras");
  });

  it("prevents non-owners from changing the team roster", async () => {
    db.getOrganizationAccess.mockResolvedValueOnce({ id: 7, name: "Northstar", ownerUserId: 1, role: "manager" });
    const caller = appRouter.createCaller(contextFor(2));
    await expect(caller.organization.removeMember({ organizationId: 7, userId: 3 })).rejects.toThrow("Only the organization owner");
  });

  it("allows only an owner to update organization embed branding", async () => {
    db.getOrganizationAccess.mockResolvedValueOnce({ id: 7, name: "Northstar", ownerUserId: 1, role: "owner" });
    const caller = appRouter.createCaller(contextFor(1));
    await expect(caller.organization.updateBranding({ organizationId: 7, logoUrl: "https://cdn.example.test/northstar.png", brandPrimary: "#14B8A6", brandAccent: "#99F6E4" })).resolves.toEqual({ success: true });
    expect(db.updateOrganizationBranding).toHaveBeenCalledWith(7, { logoUrl: "https://cdn.example.test/northstar.png", brandPrimary: "#14B8A6", brandAccent: "#99F6E4" });
  });

  it("prevents managers from changing organization branding", async () => {
    db.getOrganizationAccess.mockResolvedValueOnce({ id: 7, name: "Northstar", ownerUserId: 1, role: "manager" });
    const caller = appRouter.createCaller(contextFor(2));
    await expect(caller.organization.updateBranding({ organizationId: 7, brandPrimary: "#14B8A6" })).rejects.toThrow("Only the organization owner");
  });

  it("returns fleet embed analytics only to the organization owner", async () => {
    db.getOrganizationAccess.mockResolvedValueOnce({ id: 7, name: "Northstar", ownerUserId: 1, role: "owner" });
    db.getEmbedViewAnalyticsForOrganization.mockResolvedValueOnce({ totalViews: 3, uniqueViewers: 2, links: [], dailyViews: [{ date: "2023-11-14", views: 3 }], cameraDailyViews: [{ cameraId: 4, cameraName: "Gate", dailyViews: [{ date: "2023-11-14", views: 3 }] }] });
    const owner = appRouter.createCaller(contextFor(1));
    await expect(owner.organization.embedAnalytics({ organizationId: 7, from: 1_700_000_000_000, to: 1_700_086_400_000 })).resolves.toEqual({ totalViews: 3, uniqueViewers: 2, links: [], dailyViews: [{ date: "2023-11-14", views: 3 }], cameraDailyViews: [{ cameraId: 4, cameraName: "Gate", dailyViews: [{ date: "2023-11-14", views: 3 }] }] });
    expect(db.getEmbedViewAnalyticsForOrganization).toHaveBeenCalledWith(7, { from: 1_700_000_000_000, to: 1_700_086_400_000 });
  });

  it("returns an empty dailyViews series to the owner chart for a range with no activity", async () => {
    db.getOrganizationAccess.mockResolvedValueOnce({ id: 7, name: "Northstar", ownerUserId: 1, role: "owner" });
    db.getEmbedViewAnalyticsForOrganization.mockResolvedValueOnce({ totalViews: 0, uniqueViewers: 0, links: [], dailyViews: [{ date: "2023-11-14", views: 0 }], cameraDailyViews: [] });
    const owner = appRouter.createCaller(contextFor(1));
    await expect(owner.organization.embedAnalytics({ organizationId: 7, from: 1_700_000_000_000, to: 1_700_086_400_000 })).resolves.toEqual({ totalViews: 0, uniqueViewers: 0, links: [], dailyViews: [{ date: "2023-11-14", views: 0 }], cameraDailyViews: [] });
  });

  it("prevents non-owner organization members from viewing fleet analytics", async () => {
    db.getOrganizationAccess.mockResolvedValueOnce({ id: 7, name: "Northstar", ownerUserId: 1, role: "manager" });
    const caller = appRouter.createCaller(contextFor(2));
    await expect(caller.organization.embedAnalytics({ organizationId: 7, from: 1_700_000_000_000, to: 1_700_086_400_000 })).rejects.toThrow("Only the organization owner");
  });

  it("rejects invalid owner analytics date intervals before reading fleet data", async () => {
    const owner = appRouter.createCaller(contextFor(1));
    await expect(owner.organization.embedAnalytics({ organizationId: 7, from: 1_700_086_400_000, to: 1_700_086_400_000 })).rejects.toThrow("Choose an end date after the start date");
    expect(db.getEmbedViewAnalyticsForOrganization).not.toHaveBeenCalledWith(7, { from: 1_700_086_400_000, to: 1_700_086_400_000 });
  });

  it("returns only protected playback data and safe organization branding for an authorized embed viewer", async () => {
    db.getCameraAccess.mockResolvedValueOnce({ camera: { id: 16, userId: 1, organizationId: 7, name: "Loading Bay", rtspUrl: "rtsp://private-camera/live", status: "live", lastError: null }, role: "viewer", organization: { id: 7, name: "Northstar", logoUrl: "https://cdn.example.test/northstar.png", brandPrimary: "#14B8A6", brandAccent: "#99F6E4" } });
    db.getStreamSessionForCamera.mockResolvedValueOnce({ cameraId: 16, status: "live", manifestUrl: "https://media.example.test/hls/cam_16_1/index.m3u8?token=protected", error: null });
    const caller = appRouter.createCaller(contextFor(2));
    const result = await caller.camera.embed({ id: 16 });
    expect(result).toEqual(expect.objectContaining({ authorized: true, status: "live", manifestUrl: expect.stringContaining("token=protected"), camera: { id: 16, name: "Loading Bay", organizationId: 7 } }));
    expect(result).toEqual(expect.objectContaining({ organization: expect.objectContaining({ branding: { logoUrl: "https://cdn.example.test/northstar.png", brandPrimary: "#14B8A6", brandAccent: "#99F6E4" } }) }));
    expect(JSON.stringify(result)).not.toContain("rtsp://private-camera");
  });

  it("records an authorized embed open with only the selected presentation variant", async () => {
    db.getCameraAccess.mockResolvedValueOnce({ camera: { id: 16, userId: 1, organizationId: 7, name: "Loading Bay", rtspUrl: "rtsp://private-camera/live", status: "idle", lastError: null }, role: "viewer", organization: { id: 7, name: "Northstar" } });
    const caller = appRouter.createCaller(contextFor(2));
    await expect(caller.camera.recordEmbedView({ id: 16, theme: "ivory", preset: "mobile", showControls: false })).resolves.toEqual({ success: true });
    expect(db.recordEmbedView).toHaveBeenCalledWith({ cameraId: 16, organizationId: 7, viewerUserId: 2, embedVariant: "theme:ivory|preset:mobile|controls:hidden" });
    expect(JSON.stringify(db.recordEmbedView.mock.calls)).not.toContain("rtsp://private-camera");
  });

  it("rejects embed access for users outside the camera organization", async () => {
    db.getCameraAccess.mockResolvedValueOnce(undefined);
    const caller = appRouter.createCaller(contextFor(9));
    await expect(caller.camera.embed({ id: 16 })).resolves.toEqual({ authorized: false });
  });
});
