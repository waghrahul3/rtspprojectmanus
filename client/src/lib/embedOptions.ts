export const embedThemes = ["streamline", "midnight", "aurora", "ivory"] as const;
export type EmbedTheme = (typeof embedThemes)[number];

export const embedThemeLabels: Record<EmbedTheme, string> = {
  streamline: "Streamline",
  midnight: "Midnight",
  aurora: "Aurora",
  ivory: "Ivory",
};

export const embedPresets = ["responsive", "wall", "mobile"] as const;
export type EmbedPreset = (typeof embedPresets)[number];

export const embedPresetDefinitions: Record<EmbedPreset, { label: string; description: string; showControls: boolean; iframeStyle: string; iframeHeight: number; minimalChrome: boolean }> = {
  responsive: { label: "Responsive", description: "Fluid 16:9 player for general dashboards.", showControls: true, iframeStyle: "width:100%; aspect-ratio:16 / 9; border:0; display:block;", iframeHeight: 480, minimalChrome: false },
  wall: { label: "Wall display", description: "Large, low-distraction presentation with compact overlay chrome.", showControls: false, iframeStyle: "width:100%; min-width:960px; aspect-ratio:16 / 9; border:0; display:block;", iframeHeight: 1080, minimalChrome: true },
  mobile: { label: "Mobile dashboard", description: "Compact fluid player sized for narrow dashboard columns.", showControls: true, iframeStyle: "width:100%; max-width:480px; aspect-ratio:16 / 9; border:0; display:block;", iframeHeight: 270, minimalChrome: false },
};

export type EmbedOptions = {
  theme: EmbedTheme;
  preset: EmbedPreset;
  showControls: boolean;
};

export const defaultEmbedOptions: EmbedOptions = { theme: "streamline", preset: "responsive", showControls: true };

export function parseEmbedOptions(search: string): EmbedOptions {
  const params = new URLSearchParams(search);
  const themeCandidate = params.get("theme");
  const theme = embedThemes.includes(themeCandidate as EmbedTheme) ? themeCandidate as EmbedTheme : defaultEmbedOptions.theme;
  const presetCandidate = params.get("preset");
  const preset = embedPresets.includes(presetCandidate as EmbedPreset) ? presetCandidate as EmbedPreset : defaultEmbedOptions.preset;
  const showControls = params.has("controls") ? params.get("controls") !== "0" : embedPresetDefinitions[preset].showControls;
  return { theme, preset, showControls };
}

export function buildEmbedUrl(origin: string, cameraId: number, options: EmbedOptions = defaultEmbedOptions) {
  const url = new URL(`/embed/${cameraId}`, origin);
  if (options.theme !== defaultEmbedOptions.theme) url.searchParams.set("theme", options.theme);
  if (options.preset !== defaultEmbedOptions.preset) url.searchParams.set("preset", options.preset);
  if (options.showControls !== embedPresetDefinitions[options.preset].showControls) url.searchParams.set("controls", options.showControls ? "1" : "0");
  return url.toString();
}

export function buildIframeCode(url: string, title: string, preset: EmbedPreset = defaultEmbedOptions.preset) {
  const definition = embedPresetDefinitions[preset];
  return `<iframe src="${url}" title="${title.replaceAll('"', "&quot;")}" width="100%" height="${definition.iframeHeight}" style="${definition.iframeStyle}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
}
