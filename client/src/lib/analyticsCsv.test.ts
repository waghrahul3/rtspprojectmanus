import { describe, expect, it } from "vitest";
import { buildFleetAnalyticsCsv, getFleetAnalyticsExportState } from "./analyticsCsv";

describe("buildFleetAnalyticsCsv", () => {
  it("exports only aggregate fleet fields with a safe filename", () => {
    const result = buildFleetAnalyticsCsv("Test 1", [{ cameraName: "Gate camera", embedVariant: "theme:ivory|preset:mobile|controls:shown", totalViews: 4, uniqueViewers: 2, lastViewedAt: Date.UTC(2026, 7, 16, 10, 0, 0) }], { from: Date.UTC(2026, 7, 1), to: Date.UTC(2026, 7, 17) });
    expect(result.filename).toBe("test-1-fleet-embed-analytics-2026-08-01-to-2026-08-16.csv");
    expect(result.content).toContain('"Organization","Report from (UTC)","Report to (UTC)","Camera","Embed presentation","Embed opens","Distinct authenticated viewers","Latest open (UTC)"');
    expect(result.content).toContain('"Test 1","2026-08-01","2026-08-16","Gate camera","theme:ivory|preset:mobile|controls:shown","4","2","2026-08-16T10:00:00.000Z"');
    expect(result.content).not.toContain("rtsp");
  });

  it("neutralizes spreadsheet formulas in displayed fields", () => {
    const result = buildFleetAnalyticsCsv("=Unsafe", [{ cameraName: "+Formula", embedVariant: "preset:wall", totalViews: 0, uniqueViewers: 0, lastViewedAt: 0 }], { from: Date.UTC(2026, 0, 1), to: Date.UTC(2026, 0, 2) });
    expect(result.content).toContain('"\'=Unsafe","2026-01-01","2026-01-01","\'+Formula"');
  });

  it("keeps the no-data export action actionable with an explanatory label", () => {
    expect(getFleetAnalyticsExportState(0)).toEqual({ label: "Export CSV (no data)", ariaLabel: "Explain why fleet analytics CSV cannot be exported yet", hasData: false });
    expect(getFleetAnalyticsExportState(1)).toEqual({ label: "Export CSV", ariaLabel: "Export fleet analytics CSV", hasData: true });
  });
});
