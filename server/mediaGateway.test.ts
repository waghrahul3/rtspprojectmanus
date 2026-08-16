import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("media-server configuration", () => {
  it("reports an unavailable media service without issuing a browser-exposed request", async () => {
    const originalUrl = process.env.MEDIA_SERVER_URL;
    const originalKey = process.env.MEDIA_SERVER_API_KEY;
    delete process.env.MEDIA_SERVER_URL;
    delete process.env.MEDIA_SERVER_API_KEY;

    const { isMediaServerConfigured, verifyMediaServerCredentials } = await import("./mediaGateway");
    expect(isMediaServerConfigured()).toBe(false);
    await expect(verifyMediaServerCredentials()).resolves.toMatchObject({ valid: false, reason: "Media server is not configured" });

    process.env.MEDIA_SERVER_URL = originalUrl;
    process.env.MEDIA_SERVER_API_KEY = originalKey;
  });
});
