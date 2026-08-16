import { describe, expect, it } from "vitest";
import { getStartEligibility, planLimits, streamStatuses } from "./streamPolicy";

describe("stream policy", () => {
  it("uses exactly the four supported stream statuses", () => {
    expect(streamStatuses).toEqual(["idle", "connecting", "live", "error"]);
  });

  it("allows an idle camera within the plan limit and prevents over-capacity starts", () => {
    expect(getStartEligibility({ currentStatus: "idle", activeStreams: 1, activeLimit: planLimits.starter })).toEqual({ allowed: true, reason: null });
    expect(getStartEligibility({ currentStatus: "idle", activeStreams: 2, activeLimit: planLimits.starter })).toEqual({ allowed: false, reason: "limit_reached" });
  });

  it("does not schedule a second ffmpeg process for an active camera", () => {
    expect(getStartEligibility({ currentStatus: "connecting", activeStreams: 1, activeLimit: planLimits.studio })).toEqual({ allowed: false, reason: "already_active" });
    expect(getStartEligibility({ currentStatus: "live", activeStreams: 1, activeLimit: planLimits.studio })).toEqual({ allowed: false, reason: "already_active" });
  });
});
