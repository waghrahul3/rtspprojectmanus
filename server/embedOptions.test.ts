import { describe, expect, it } from "vitest";
import { buildEmbedUrl, buildIframeCode, defaultEmbedOptions, parseEmbedOptions } from "../client/src/lib/embedOptions";

describe("secure embed options", () => {
  it("uses a predictable, safe default when options are omitted or unrecognized", () => {
    expect(parseEmbedOptions("")).toEqual(defaultEmbedOptions);
    expect(parseEmbedOptions("?theme=<script>&controls=yes")).toEqual(defaultEmbedOptions);
  });

  it("accepts only allowlisted themes and responsive presets with preset-specific control defaults", () => {
    expect(parseEmbedOptions("?theme=aurora&preset=wall")).toEqual({ theme: "aurora", preset: "wall", showControls: false });
    expect(parseEmbedOptions("?theme=ivory&preset=mobile&controls=0")).toEqual({ theme: "ivory", preset: "mobile", showControls: false });
  });

  it("creates secure URLs and iframe code with preset sizing without altering authorization parameters", () => {
    const url = buildEmbedUrl("https://stream.example", 24, { theme: "midnight", preset: "wall", showControls: false });
    expect(url).toBe("https://stream.example/embed/24?theme=midnight&preset=wall");
    expect(buildEmbedUrl("https://stream.example", 24, { theme: "streamline", preset: "mobile", showControls: false })).toBe("https://stream.example/embed/24?preset=mobile&controls=0");
    expect(buildEmbedUrl("https://stream.example", 24)).toBe("https://stream.example/embed/24");
    expect(buildIframeCode(url, 'Dock "A"', "wall")).toContain('height="1080" style="width:100%; min-width:960px;');
    expect(buildIframeCode(url, 'Dock "A"', "mobile")).toContain('height="270" style="width:100%; max-width:480px;');
    expect(buildIframeCode(url, 'Dock "A"')).toContain('title="Dock &quot;A&quot;"');
  });
});
