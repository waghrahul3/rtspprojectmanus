export const streamStatuses = ["idle", "connecting", "live", "error"] as const;
export type StreamStatus = (typeof streamStatuses)[number];

export const planLimits = { starter: 2, studio: 6, scale: 20 } as const;

export function getStartEligibility(input: { currentStatus: StreamStatus; activeStreams: number; activeLimit: number }) {
  if (input.currentStatus === "connecting" || input.currentStatus === "live") {
    return { allowed: false as const, reason: "already_active" as const };
  }
  if (input.activeStreams >= input.activeLimit) {
    return { allowed: false as const, reason: "limit_reached" as const };
  }
  return { allowed: true as const, reason: null };
}
