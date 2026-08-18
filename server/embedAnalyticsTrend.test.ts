import { describe, expect, it } from "vitest";
import { buildCameraDailyViewTrends, buildDailyViewTrend } from "./db";

describe("buildDailyViewTrend", () => {
  const range = { from: Date.UTC(2026, 7, 14), to: Date.UTC(2026, 7, 17) };

  it("filters events to the selected UTC range and fills missing days with zero", () => {
    const trend = buildDailyViewTrend(range, [
      Date.UTC(2026, 7, 13, 23, 59),
      Date.UTC(2026, 7, 14, 12),
      Date.UTC(2026, 7, 16, 1),
      Date.UTC(2026, 7, 16, 23, 59),
      Date.UTC(2026, 7, 17),
    ]);

    expect(trend).toEqual([
      { date: "2026-08-14", views: 1 },
      { date: "2026-08-15", views: 0 },
      { date: "2026-08-16", views: 2 },
    ]);
  });

  it("returns a complete zero-filled series when no events fall in the selected range", () => {
    expect(buildDailyViewTrend(range, [Date.UTC(2026, 7, 13), Date.UTC(2026, 7, 17)])).toEqual([
      { date: "2026-08-14", views: 0 },
      { date: "2026-08-15", views: 0 },
      { date: "2026-08-16", views: 0 },
    ]);
  });

  it("keeps camera series isolated, zero-filled, and ordered by selected-range views", () => {
    const series = buildCameraDailyViewTrends(range, [
      { cameraId: 2, cameraName: "South gate", viewedAt: Date.UTC(2026, 7, 14, 3) },
      { cameraId: 1, cameraName: "Loading bay", viewedAt: Date.UTC(2026, 7, 16, 3) },
      { cameraId: 1, cameraName: "Loading bay", viewedAt: Date.UTC(2026, 7, 16, 4) },
      { cameraId: 2, cameraName: "South gate", viewedAt: Date.UTC(2026, 7, 17) },
    ]);
    expect(series).toEqual([
      { cameraId: 1, cameraName: "Loading bay", dailyViews: [{ date: "2026-08-14", views: 0 }, { date: "2026-08-15", views: 0 }, { date: "2026-08-16", views: 2 }] },
      { cameraId: 2, cameraName: "South gate", dailyViews: [{ date: "2026-08-14", views: 1 }, { date: "2026-08-15", views: 0 }, { date: "2026-08-16", views: 0 }] },
    ]);
  });
});
