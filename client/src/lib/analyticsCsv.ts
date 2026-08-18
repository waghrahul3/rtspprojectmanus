export type FleetAnalyticsCsvLink = {
  cameraName: string;
  embedVariant: string;
  totalViews: number;
  uniqueViewers: number;
  lastViewedAt: number;
};

export type FleetAnalyticsCsvRange = { from: number; to: number };

function csvCell(value: string | number) {
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function safeFilenamePart(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "organization";
}

function utcDate(value: number) {
  return new Date(value).toISOString().slice(0, 10);
}

export function buildFleetAnalyticsCsv(organizationName: string, links: FleetAnalyticsCsvLink[], range: FleetAnalyticsCsvRange) {
  const reportTo = range.to - 1;
  const header = ["Organization", "Report from (UTC)", "Report to (UTC)", "Camera", "Embed presentation", "Embed opens", "Distinct authenticated viewers", "Latest open (UTC)"];
  const rows = links.map(link => [
    organizationName,
    utcDate(range.from),
    utcDate(reportTo),
    link.cameraName,
    link.embedVariant,
    link.totalViews,
    link.uniqueViewers,
    link.lastViewedAt ? new Date(link.lastViewedAt).toISOString() : "",
  ]);
  return {
    filename: `${safeFilenamePart(organizationName)}-fleet-embed-analytics-${utcDate(range.from)}-to-${utcDate(reportTo)}.csv`,
    content: [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n"),
  };
}

export function getFleetAnalyticsExportState(linkCount: number) {
  return linkCount > 0
    ? { label: "Export CSV", ariaLabel: "Export fleet analytics CSV", hasData: true }
    : { label: "Export CSV (no data)", ariaLabel: "Explain why fleet analytics CSV cannot be exported yet", hasData: false };
}
