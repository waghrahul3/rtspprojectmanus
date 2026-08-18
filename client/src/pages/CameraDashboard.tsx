import { HlsPreview } from "@/components/HlsPreview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { buildEmbedUrl, buildIframeCode, defaultEmbedOptions, EmbedOptions, EmbedPreset, EmbedTheme, embedPresetDefinitions, embedThemeLabels } from "@/lib/embedOptions";
import { trpc } from "@/lib/trpc";
import { Aperture, Building2, Camera, CircleAlert, CirclePause, CirclePlay, Code2, Copy, MoreHorizontal, Palette, Pencil, Plus, Radio, ScanLine, Trash2 } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

type Status = "idle" | "connecting" | "live" | "error";

const statusStyle: Record<Status, string> = {
  idle: "border-slate-500/30 bg-slate-400/10 text-slate-300",
  connecting: "border-amber-400/30 bg-amber-300/10 text-amber-200",
  live: "border-emerald-400/30 bg-emerald-300/10 text-emerald-200",
  error: "border-rose-400/30 bg-rose-300/10 text-rose-200",
};

function StatusBadge({ status }: { status: Status }) {
  return <Badge className={`gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-[0.04em] ${statusStyle[status]}`}><span className={`h-1.5 w-1.5 rounded-full ${status === "live" ? "animate-pulse bg-emerald-300" : status === "error" ? "bg-rose-300" : status === "connecting" ? "bg-amber-200" : "bg-slate-400"}`} />{status}</Badge>;
}

function CameraForm({ initialName = "", onSubmit, submitLabel, busy }: { initialName?: string; onSubmit: (name: string, rtspUrl?: string) => void; submitLabel: string; busy?: boolean }) {
  const [name, setName] = useState(initialName);
  const [rtspUrl, setRtspUrl] = useState("");
  const [formError, setFormError] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = rtspUrl.trim();
    if (trimmedName.length < 2) {
      setFormError("Enter a camera name with at least two characters.");
      return;
    }
    if (!initialName && !trimmedUrl) {
      setFormError("Enter an RTSP source URL.");
      return;
    }
    if (trimmedUrl && !/^rtsps?:\/\//i.test(trimmedUrl)) {
      setFormError("Use an rtsp:// or rtsps:// source URL.");
      return;
    }
    setFormError("");
    onSubmit(trimmedName, trimmedUrl || undefined);
  };
  return <form onSubmit={submit} className="space-y-4">
    <div className="space-y-2"><Label htmlFor="camera-name">Camera name</Label><Input id="camera-name" value={name} onChange={event => setName(event.target.value)} placeholder="Loading dock" minLength={2} required aria-invalid={Boolean(formError)} aria-describedby={formError ? "camera-form-error" : undefined} /></div>
    <div className="space-y-2"><Label htmlFor="camera-rtsp">RTSP URL {initialName ? <span className="text-muted-foreground">(replace optional)</span> : null}</Label><Input id="camera-rtsp" type="password" value={rtspUrl} onChange={event => setRtspUrl(event.target.value)} placeholder="rtsp://user:password@camera.example/stream" required={!initialName} aria-invalid={Boolean(formError)} aria-describedby={formError ? "camera-form-error" : undefined} /></div>
    <p className="text-xs leading-5 text-muted-foreground">The source address is encrypted at rest and remains server-side. It is never returned to the browser.</p>
    {formError && <p id="camera-form-error" role="alert" className="rounded-md border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">{formError}</p>}
    <DialogFooter><Button type="submit" disabled={busy}>{busy ? "Saving…" : submitLabel}</Button></DialogFooter>
  </form>;
}

export default function CameraDashboard() {
  const utils = trpc.useUtils();
  const { data: organizations } = trpc.organization.list.useQuery();
  const [organizationId, setOrganizationId] = useState<number | null>(null);
  const cameraListInput = useMemo(() => organizationId ? { organizationId } : undefined, [organizationId]);
  const { data: cameras, isLoading, error } = trpc.camera.list.useQuery(cameraListInput, { refetchInterval: 1000, refetchOnWindowFocus: true });
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [embedCamera, setEmbedCamera] = useState<{ id: number; name: string } | null>(null);
  const activeOrganization = organizations?.find(organization => organization.id === organizationId) ?? null;
  const canManage = !activeOrganization || ["owner", "manager", "operator"].includes(activeOrganization.role);
  const create = trpc.camera.create.useMutation({ onSuccess: () => { utils.camera.list.invalidate(); setAddOpen(false); toast.success("Camera added"); }, onError: error => toast.error(error.message) });
  const update = trpc.camera.update.useMutation({ onSuccess: () => { utils.camera.list.invalidate(); setEditing(null); toast.success("Camera updated"); }, onError: error => toast.error(error.message) });
  const remove = trpc.camera.remove.useMutation({ onSuccess: () => { utils.camera.list.invalidate(); toast.success("Camera removed"); }, onError: error => toast.error(error.message) });
  const start = trpc.camera.start.useMutation({ onSuccess: data => { utils.camera.list.invalidate(); if (data.status === "error") toast.error(data.error ?? "Unable to start stream"); else toast.success("Stream start requested"); }, onError: error => toast.error(error.message) });
  const stop = trpc.camera.stop.useMutation({ onSuccess: () => { utils.camera.list.invalidate(); toast.success("Stream stopped"); }, onError: error => toast.error(error.message) });

  const metrics = useMemo(() => ({ total: cameras?.length ?? 0, live: cameras?.filter(camera => camera.status === "live").length ?? 0, attention: cameras?.filter(camera => camera.status === "error").length ?? 0 }), [cameras]);
  const placeholder = () => toast("coming soon");

  return <div className="mx-auto max-w-[1600px] space-y-8 pb-10">
    <section className="flex flex-col justify-between gap-5 border-b border-white/10 pb-7 lg:flex-row lg:items-end">
      <div><div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300"><Radio className="h-3.5 w-3.5" /> Stream control</div><h1 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">Camera fleet</h1><p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Private RTSP sources, browser-native HLS playback, and live status orchestration in one focused workspace.</p><div className="mt-4 flex max-w-md items-center gap-2"><Building2 className="h-4 w-4 text-slate-500" /><Select value={organizationId ? String(organizationId) : "personal"} onValueChange={value => setOrganizationId(value === "personal" ? null : Number(value))}><SelectTrigger className="border-white/10 bg-white/[0.035] text-sm text-slate-200"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="personal">Personal workspace</SelectItem>{organizations?.map(organization => <SelectItem key={organization.id} value={String(organization.id)}>{organization.name} · {organization.role}</SelectItem>)}</SelectContent></Select></div>{activeOrganization ? <p className="mt-2 text-xs text-slate-500">Shared fleet · Your role: <span className="capitalize text-slate-300">{activeOrganization.role}</span>{canManage ? "" : " · View-only access"}</p> : null}</div>
      <Dialog open={addOpen} onOpenChange={setAddOpen}><DialogTrigger asChild><Button disabled={!canManage} className="bg-emerald-300 text-slate-950 hover:bg-emerald-200"><Plus className="mr-2 h-4 w-4" />Add camera</Button></DialogTrigger><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Add a camera</DialogTitle><DialogDescription>Register a private RTSP source for {activeOrganization ? activeOrganization.name : "your personal workspace"}.</DialogDescription></DialogHeader><CameraForm busy={create.isPending} submitLabel="Add camera" onSubmit={(name, rtspUrl) => { if (rtspUrl) create.mutate({ name, rtspUrl, ...(organizationId ? { organizationId } : {}) }); }} /></DialogContent></Dialog>
    </section>

    <section className="grid gap-3 sm:grid-cols-3"><Metric icon={Camera} label="Registered cameras" value={metrics.total} tone="text-sky-300" /><Metric icon={CirclePlay} label="Live now" value={metrics.live} tone="text-emerald-300" /><Metric icon={CircleAlert} label="Needs attention" value={metrics.attention} tone="text-rose-300" /></section>

    {isLoading ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-[335px] rounded-2xl bg-white/[0.05]" />)}</div> : error ? <div className="rounded-2xl border border-rose-400/20 bg-rose-400/10 p-6 text-sm text-rose-100">Unable to load your camera fleet: {error.message}</div> : cameras?.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{cameras.map(camera => <article key={camera.id} className="group overflow-hidden rounded-2xl border border-white/[0.09] bg-[#121d25] shadow-[0_18px_50px_rgba(0,0,0,0.18)] transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200/20">
      <div className="relative aspect-video overflow-hidden"><HlsPreview manifestUrl={camera.manifestUrl} status={camera.status as Status} name={camera.name} /><div className="absolute left-3 top-3"><StatusBadge status={camera.status as Status} /></div></div>
      <div className="space-y-4 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate text-base font-semibold text-white">{camera.name}</h2><p className="mt-1 text-xs text-slate-500">{activeOrganization ? "Shared source" : "Private source"} · Last updated {new Date(camera.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p></div><div className="flex gap-1"><Button disabled={!canManage} variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:bg-white/10 hover:text-white" onClick={() => setEditing({ id: camera.id, name: camera.name })} aria-label={`Edit ${camera.name}`}><Pencil className="h-3.5 w-3.5" /></Button><Button disabled={!canManage} variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:bg-rose-400/10 hover:text-rose-200" onClick={() => { if (window.confirm(`Remove ${camera.name}?`)) remove.mutate({ id: camera.id }); }} aria-label={`Remove ${camera.name}`}><Trash2 className="h-3.5 w-3.5" /></Button></div></div>
      {camera.status === "error" && <p className="rounded-lg border border-rose-400/15 bg-rose-400/[0.07] px-3 py-2 text-xs leading-5 text-rose-200">{camera.lastError ?? camera.streamError ?? "The stream could not be established."}</p>}
      <div className="flex items-center gap-2 border-t border-white/[0.07] pt-3"><Button size="sm" className="flex-1 bg-white text-slate-950 hover:bg-slate-200" disabled={!canManage || start.isPending || camera.status === "connecting" || camera.status === "live"} onClick={() => start.mutate({ id: camera.id })}><CirclePlay className="mr-1.5 h-3.5 w-3.5" />Start</Button><Button size="sm" variant="outline" className="flex-1 border-white/10 bg-transparent text-slate-200 hover:bg-white/10 hover:text-white" disabled={!canManage || stop.isPending || camera.status === "idle"} onClick={() => stop.mutate({ id: camera.id })}><CirclePause className="mr-1.5 h-3.5 w-3.5" />Stop</Button><Button size="icon" variant="ghost" className="h-8 w-8 text-slate-400 hover:bg-emerald-300/10 hover:text-emerald-100" onClick={() => setEmbedCamera({ id: camera.id, name: camera.name })} aria-label={`Configure secure embed for ${camera.name}`}><Palette className="h-3.5 w-3.5" /></Button><Button size="icon" variant="ghost" className="h-8 w-8 text-slate-400 hover:bg-white/10 hover:text-white" onClick={placeholder} aria-label="Recording coming soon"><Aperture className="h-4 w-4" /></Button><Button size="icon" variant="ghost" className="h-8 w-8 text-slate-400 hover:bg-white/10 hover:text-white" onClick={placeholder} aria-label="Snapshot coming soon"><ScanLine className="h-4 w-4" /></Button></div></div>
    </article>)}</div> : <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center"><div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-300/10 text-emerald-200"><Camera className="h-6 w-6" /></div><h2 className="mt-5 text-lg font-semibold text-white">Your fleet is clear</h2><p className="mt-2 max-w-sm text-sm leading-6 text-slate-400">Add your first camera to begin managing a private stream source. Source credentials are never displayed in the dashboard.</p><Button className="mt-6 bg-emerald-300 text-slate-950 hover:bg-emerald-200" onClick={() => setAddOpen(true)}><Plus className="mr-2 h-4 w-4" />Add first camera</Button></div>}

    <Dialog open={Boolean(editing)} onOpenChange={open => { if (!open) setEditing(null); }}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Edit camera</DialogTitle><DialogDescription>Change the visible name or securely replace its RTSP source.</DialogDescription></DialogHeader>{editing && <CameraForm initialName={editing.name} busy={update.isPending} submitLabel="Save changes" onSubmit={(name, rtspUrl) => update.mutate({ id: editing.id, name, ...(rtspUrl ? { rtspUrl } : {}) })} />}</DialogContent></Dialog>
    <Dialog open={Boolean(embedCamera)} onOpenChange={open => { if (!open) setEmbedCamera(null); }}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Customize secure embed</DialogTitle><DialogDescription>Choose the visual theme and player-control behavior. These URL options do not change camera authorization.</DialogDescription></DialogHeader>{embedCamera && <EmbedConfigurator camera={embedCamera} />}</DialogContent></Dialog>
  </div>;
}

function EmbedConfigurator({ camera }: { camera: { id: number; name: string } }) {
  const [options, setOptions] = useState<EmbedOptions>(defaultEmbedOptions);
  const url = useMemo(() => buildEmbedUrl(window.location.origin, camera.id, options), [camera.id, options]);
  const copy = (value: string, message: string) => navigator.clipboard.writeText(value).then(() => toast.success(message)).catch(() => toast.error("Unable to copy embed code"));
  const preset = embedPresetDefinitions[options.preset];
  return <div className="space-y-5"><div className="space-y-2"><Label htmlFor="embed-preset">Responsive preset</Label><Select value={options.preset} onValueChange={value => { const next = value as EmbedPreset; setOptions(current => ({ ...current, preset: next, showControls: embedPresetDefinitions[next].showControls })); }}><SelectTrigger id="embed-preset"><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(embedPresetDefinitions) as EmbedPreset[]).map(value => <SelectItem key={value} value={value}>{embedPresetDefinitions[value].label}</SelectItem>)}</SelectContent></Select><p className="text-xs leading-5 text-slate-400">{preset.description} Generated iframe height: {preset.iframeHeight}px.</p></div><div className="space-y-2"><Label htmlFor="embed-theme">Brand theme</Label><Select value={options.theme} onValueChange={theme => setOptions(current => ({ ...current, theme: theme as EmbedTheme }))}><SelectTrigger id="embed-theme"><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(embedThemeLabels) as EmbedTheme[]).map(theme => <SelectItem key={theme} value={theme}>{embedThemeLabels[theme]}</SelectItem>)}</SelectContent></Select></div><div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><div className="flex items-center justify-between gap-4"><div><p className="text-sm font-medium text-white">Native player controls</p><p className="mt-1 text-xs leading-5 text-slate-400">{options.showControls ? "Viewers can use video playback controls." : "Playback controls are hidden for a cleaner display."}</p></div><Button type="button" variant={options.showControls ? "outline" : "default"} className={options.showControls ? "border-white/15 bg-transparent text-white" : "bg-emerald-300 text-slate-950 hover:bg-emerald-200"} onClick={() => setOptions(current => ({ ...current, showControls: !current.showControls }))}>{options.showControls ? "Shown" : "Hidden"}</Button></div></div><div className="space-y-2"><Label htmlFor="embed-url">Secure player URL</Label><Input id="embed-url" value={url} readOnly className="border-white/10 bg-black/20 text-xs text-slate-300" /></div><DialogFooter className="gap-2 sm:gap-2"><Button type="button" variant="outline" className="border-white/15 bg-transparent text-white hover:bg-white/10" onClick={() => copy(url, "Secure embed URL copied")}><Copy className="mr-2 h-4 w-4" />Copy URL</Button><Button type="button" className="bg-emerald-300 text-slate-950 hover:bg-emerald-200" onClick={() => copy(buildIframeCode(url, `${camera.name} secure camera playback`, options.preset), "Iframe code copied")}><Code2 className="mr-2 h-4 w-4" />Copy iframe</Button></DialogFooter></div>;
}

function Metric({ icon: Icon, label, value, tone }: { icon: typeof Camera; label: string; value: number; tone: string }) {
  return <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4"><div className="flex items-center justify-between"><p className="text-xs font-medium text-slate-400">{label}</p><Icon className={`h-4 w-4 ${tone}`} /></div><p className="mt-4 font-display text-3xl font-semibold text-white">{value}</p></div>;
}
