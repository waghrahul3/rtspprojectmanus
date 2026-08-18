import { useAuth } from "@/_core/hooks/useAuth";
import { HlsPreview } from "@/components/HlsPreview";
import { Button } from "@/components/ui/button";
import { startLogin } from "@/const";
import { EmbedTheme, embedPresetDefinitions, parseEmbedOptions } from "@/lib/embedOptions";
import { trpc } from "@/lib/trpc";
import { AlertTriangle, LockKeyhole, RadioTower } from "lucide-react";
import { CSSProperties, useEffect, useRef } from "react";

const themeClasses: Record<EmbedTheme, { shell: string; header: string; panel: string; accent: string; muted: string }> = {
  streamline: { shell: "bg-[#071017] text-white", header: "border-white/[0.08] bg-[#0b151c]/95", panel: "border-white/[0.08] bg-[#0c171f]", accent: "border-emerald-300/20 bg-emerald-300/10 text-emerald-200", muted: "text-slate-500" },
  midnight: { shell: "bg-[#090b17] text-slate-100", header: "border-indigo-300/15 bg-[#10142a]/95", panel: "border-indigo-300/15 bg-[#10142a]", accent: "border-indigo-300/25 bg-indigo-300/10 text-indigo-100", muted: "text-indigo-200/50" },
  aurora: { shell: "bg-[#061513] text-emerald-50", header: "border-teal-200/15 bg-[#08201d]/95", panel: "border-teal-200/15 bg-[#08201d]", accent: "border-teal-200/25 bg-teal-200/10 text-teal-100", muted: "text-teal-100/50" },
  ivory: { shell: "bg-[#f4f0e8] text-[#2e2922]", header: "border-[#3f372b]/15 bg-[#fffdf8]/95", panel: "border-[#3f372b]/15 bg-[#fffdf8]", accent: "border-[#a3643d]/25 bg-[#a3643d]/10 text-[#75401f]", muted: "text-[#6d6357]" },
};

export default function EmbedPlayer({ cameraId }: { cameraId: number }) {
  const { user, loading } = useAuth();
  const options = parseEmbedOptions(window.location.search);
  const theme = themeClasses[options.theme];
  const preset = embedPresetDefinitions[options.preset];
  const validCameraId = Number.isInteger(cameraId) && cameraId > 0;
  const { data, isLoading, error } = trpc.camera.embed.useQuery({ id: validCameraId ? cameraId : 0 }, { enabled: Boolean(user) && validCameraId, retry: false, refetchInterval: data => data.state.data ? 1000 : false, refetchOnWindowFocus: true });
  const recordEmbedView = trpc.camera.recordEmbedView.useMutation();
  const recordedEmbedKey = useRef<string | null>(null);

  useEffect(() => {
    document.title = data?.authorized ? `${data.camera.name} — Secure Streamline Embed` : "Secure Streamline Embed";
  }, [data]);

  useEffect(() => {
    const embedData = data;
    if (!embedData || !embedData.authorized) return;
    const key = `${embedData.camera.id}:${options.theme}:${options.preset}:${options.showControls}`;
    if (recordedEmbedKey.current === key) return;
    recordedEmbedKey.current = key;
    recordEmbedView.mutate({ id: embedData.camera.id, theme: options.theme, preset: options.preset, showControls: options.showControls });
  }, [data?.authorized, data?.camera?.id, options.preset, options.showControls, options.theme, recordEmbedView]);

  if (loading) return <EmbedMessage theme={theme} icon={<RadioTower className="h-5 w-5 animate-pulse" />} title="Checking secure access" description="Verifying your organization membership before loading this camera." />;
  if (!user) return <EmbedMessage theme={theme} icon={<LockKeyhole className="h-5 w-5" />} title="Sign in required" description="This embedded camera is available only to authenticated members of its organization." action={<Button onClick={() => startLogin()} className="bg-emerald-300 text-slate-950 hover:bg-emerald-200">Sign in to view</Button>} />;
  if (!validCameraId) return <EmbedMessage theme={theme} icon={<AlertTriangle className="h-5 w-5" />} title="Invalid embed URL" description="This player link does not include a valid camera identifier." />;
  if (error) return <EmbedMessage theme={theme} icon={<LockKeyhole className="h-5 w-5" />} title="Access restricted" description="You are not an authorized owner or organization member for this camera." />;
  if (isLoading) return <EmbedMessage theme={theme} icon={<RadioTower className="h-5 w-5 animate-pulse" />} title="Loading secure stream" description="Authorizing the camera player." />;
  if (!data || !data.authorized) return <EmbedMessage theme={theme} icon={<LockKeyhole className="h-5 w-5" />} title="Access restricted" description="You are not an authorized owner or organization member for this camera." />;
  const branding = data.organization?.branding;
  const primary = branding?.brandPrimary ?? "#6EE7B7";
  const accent = branding?.brandAccent ?? primary;
  const brandMarkStyle: CSSProperties = { borderColor: `${primary}55`, backgroundColor: `${primary}1A`, color: accent };
  const headerStyle: CSSProperties = { borderColor: `${primary}28` };

  return <main className={`min-h-screen overflow-hidden ${theme.shell}`}>
    <header style={headerStyle} className={`flex items-center justify-between gap-4 border-b px-4 py-3 backdrop-blur sm:px-5 ${theme.header} ${preset.minimalChrome ? "sr-only" : ""}`}>
      <div className="flex min-w-0 items-center gap-3"><span style={brandMarkStyle} className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border">{branding?.logoUrl ? <img src={branding.logoUrl} alt="" className="h-full w-full object-contain p-1" /> : <RadioTower className="h-4 w-4" />}</span><div className="min-w-0"><p className="truncate text-sm font-semibold">{data.camera.name}</p><p className={`truncate text-[11px] uppercase tracking-[0.15em] ${theme.muted}`}>{data.organization ? `${data.organization.name} · ${data.organization.role}` : "Personal camera"}</p></div></div>
      <span style={data.status === "live" ? brandMarkStyle : undefined} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${data.status === "live" ? "text-white" : data.status === "error" ? "border-rose-300/25 bg-rose-300/10 text-rose-100" : "border-slate-300/15 bg-slate-300/5 text-slate-300"}`}>{data.status}</span>
    </header>
    <section className="relative aspect-video min-h-[240px] w-full bg-black"><HlsPreview name={data.camera.name} status={data.status} manifestUrl={data.manifestUrl} showControls={options.showControls} />{preset.minimalChrome ? <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent px-4 py-3 text-white"><span className="flex min-w-0 items-center gap-2 truncate text-sm font-semibold">{branding?.logoUrl ? <img src={branding.logoUrl} alt="" className="h-5 w-5 rounded object-contain" /> : null}{data.camera.name}</span><span style={{ backgroundColor: `${primary}B3`, color: accent }} className="rounded-full px-2 py-1 text-[11px] font-semibold">{data.status}</span></div> : null}</section>
    <footer style={headerStyle} className={`flex items-center gap-2 border-t px-4 py-2 text-xs ${theme.header} ${theme.muted} ${preset.minimalChrome ? "sr-only" : ""}`}><LockKeyhole className="h-3.5 w-3.5" style={{ color: accent }} /> RTSP credentials remain private. Playback is authorized on every page refresh.{!options.showControls ? " Native player controls are hidden." : ""}</footer>
  </main>;
}

function EmbedMessage({ icon, title, description, action, theme }: { icon: React.ReactNode; title: string; description: string; action?: React.ReactNode; theme: (typeof themeClasses)[EmbedTheme] }) {
  return <main className={`flex min-h-screen items-center justify-center p-6 ${theme.shell}`}><section className={`w-full max-w-md rounded-2xl border p-7 text-center shadow-2xl ${theme.panel}`}><div className={`mx-auto flex h-11 w-11 items-center justify-center rounded-xl border ${theme.accent}`}>{icon}</div><h1 className="mt-5 text-lg font-semibold">{title}</h1><p className={`mt-2 text-sm leading-6 ${theme.muted}`}>{description}</p>{action ? <div className="mt-6">{action}</div> : null}</section></main>;
}
