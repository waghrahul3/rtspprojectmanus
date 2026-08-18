import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { buildFleetAnalyticsCsv, getFleetAnalyticsExportState } from "@/lib/analyticsCsv";
import { trpc } from "@/lib/trpc";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { BarChart3, Building2, Crown, Download, Eye, MailPlus, Palette, ShieldCheck, Trash2, UsersRound } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

type TeamRole = "owner" | "manager" | "operator" | "viewer";

const roleDescription: Record<TeamRole, string> = {
  owner: "Manages members, billing responsibility, and all camera controls.",
  manager: "Manages shared cameras and their stream controls.",
  operator: "Manages shared cameras and their stream controls.",
  viewer: "Views the shared fleet and live previews without camera controls.",
};

function RoleBadge({ role }: { role: TeamRole }) {
  const styles: Record<TeamRole, string> = {
    owner: "border-amber-300/25 bg-amber-300/10 text-amber-100",
    manager: "border-sky-300/25 bg-sky-300/10 text-sky-100",
    operator: "border-emerald-300/25 bg-emerald-300/10 text-emerald-100",
    viewer: "border-slate-300/20 bg-slate-300/10 text-slate-200",
  };
  return <Badge className={`border ${styles[role]} rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize`}>{role}</Badge>;
}

export default function Organizations() {
  const utils = trpc.useUtils();
  const { data: organizations, isLoading } = trpc.organization.list.useQuery();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [memberOpen, setMemberOpen] = useState(false);
  const [analyticsFromDate, setAnalyticsFromDate] = useState(() => { const date = new Date(); date.setUTCDate(date.getUTCDate() - 29); return date.toISOString().slice(0, 10); });
  const [analyticsToDate, setAnalyticsToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const selected = useMemo(() => organizations?.find(item => item.id === selectedId) ?? null, [organizations, selectedId]);
  const memberInput = useMemo(() => ({ organizationId: selectedId ?? 0 }), [selectedId]);
  const members = trpc.organization.members.useQuery(memberInput, { enabled: Boolean(selectedId) });
  const canManageMembers = selected?.role === "owner";
  const analyticsRange = useMemo(() => {
    const from = Date.parse(`${analyticsFromDate}T00:00:00.000Z`);
    const inclusiveEnd = Date.parse(`${analyticsToDate}T00:00:00.000Z`);
    return { from, to: inclusiveEnd + 86_400_000 };
  }, [analyticsFromDate, analyticsToDate]);
  const ownerAnalyticsInput = useMemo(() => ({ organizationId: selectedId ?? 0, from: analyticsRange.from, to: analyticsRange.to }), [selectedId, analyticsRange]);
  const embedAnalytics = trpc.organization.embedAnalytics.useQuery(ownerAnalyticsInput, { enabled: Boolean(selectedId) && canManageMembers });

  useEffect(() => {
    if (!selectedId && organizations?.[0]) setSelectedId(organizations[0].id);
    if (selectedId && organizations && !organizations.some(item => item.id === selectedId)) setSelectedId(organizations[0]?.id ?? null);
  }, [organizations, selectedId]);

  const create = trpc.organization.create.useMutation({ onSuccess: organization => { utils.organization.list.invalidate(); setSelectedId(organization.id); setCreateOpen(false); toast.success("Organization created"); }, onError: error => toast.error(error.message) });
  const addMember = trpc.organization.addMember.useMutation({ onSuccess: () => { if (selectedId) utils.organization.members.invalidate({ organizationId: selectedId }); setMemberOpen(false); toast.success("Team member updated"); }, onError: error => toast.error(error.message) });
  const updateRole = trpc.organization.updateMemberRole.useMutation({ onSuccess: () => { if (selectedId) utils.organization.members.invalidate({ organizationId: selectedId }); toast.success("Role updated"); }, onError: error => toast.error(error.message) });
  const removeMember = trpc.organization.removeMember.useMutation({ onSuccess: () => { if (selectedId) utils.organization.members.invalidate({ organizationId: selectedId }); toast.success("Member removed"); }, onError: error => toast.error(error.message) });
  const updateBranding = trpc.organization.updateBranding.useMutation({ onSuccess: () => { utils.organization.list.invalidate(); toast.success("Embed branding updated"); }, onError: error => toast.error(error.message) });

  return <div className="mx-auto max-w-[1500px] space-y-8 pb-10">
    <section className="flex flex-col justify-between gap-5 border-b border-white/10 pb-7 lg:flex-row lg:items-end">
      <div><div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300"><UsersRound className="h-3.5 w-3.5" /> Shared operations</div><h1 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">Organizations</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Create a shared camera workspace, then give signed-in teammates the least privilege they need to operate the fleet.</p></div>
      <Dialog open={createOpen} onOpenChange={setCreateOpen}><DialogTrigger asChild><Button className="bg-emerald-300 text-slate-950 hover:bg-emerald-200"><Building2 className="mr-2 h-4 w-4" />New organization</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Create an organization</DialogTitle><DialogDescription>You will become its owner and can add teammates after they sign in to Streamline once.</DialogDescription></DialogHeader><OrganizationForm busy={create.isPending} submitLabel="Create organization" onSubmit={name => create.mutate({ name })} /></DialogContent></Dialog>
    </section>

    {isLoading ? <div className="grid gap-5 lg:grid-cols-[320px_1fr]"><Skeleton className="h-72 rounded-2xl bg-white/[0.05]" /><Skeleton className="h-72 rounded-2xl bg-white/[0.05]" /></div> : organizations?.length ? <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
      <aside className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3"><p className="px-2 pb-3 pt-1 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Your workspaces</p><div className="space-y-1">{organizations.map(organization => <button key={organization.id} onClick={() => setSelectedId(organization.id)} className={`w-full rounded-xl px-3 py-3 text-left transition ${organization.id === selectedId ? "bg-emerald-300/10 text-white" : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"}`}><div className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2 truncate text-sm font-medium">{organization.logoUrl ? <img src={organization.logoUrl} alt="" className="h-5 w-5 rounded object-contain" /> : <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: organization.brandPrimary ?? "#6EE7B7" }} />}{organization.name}</span><RoleBadge role={organization.role as TeamRole} /></div><p className="mt-1 text-xs text-slate-500">Shared camera fleet</p></button>)}</div></aside>
      <section className="rounded-2xl border border-white/[0.08] bg-[#121d25] p-5 sm:p-6">{selected ? <><div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-start"><div><div className="flex items-center gap-2">{selected.logoUrl ? <img src={selected.logoUrl} alt="" className="h-8 w-8 rounded-lg object-contain" /> : <span className="h-4 w-4 rounded" style={{ backgroundColor: selected.brandPrimary ?? "#6EE7B7" }} />}<h2 className="font-display text-2xl font-semibold text-white">{selected.name}</h2><RoleBadge role={selected.role as TeamRole} /></div><p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">{roleDescription[selected.role as TeamRole]}</p></div>{canManageMembers ? <div className="flex flex-wrap gap-2"><a href="/subscription" className="inline-flex h-10 items-center rounded-md border border-emerald-300/30 bg-emerald-300/10 px-3 text-sm font-medium text-emerald-100 transition hover:bg-emerald-300/20">Plan &amp; billing</a><Dialog><DialogTrigger asChild><Button variant="outline" className="border-white/10 bg-white/[0.04] text-white hover:bg-white/10"><Palette className="mr-2 h-4 w-4" />Embed branding</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Organization embed branding</DialogTitle><DialogDescription>Saved colors and an optional HTTPS logo are shown only after an authorized user opens one of this organization’s camera embeds.</DialogDescription></DialogHeader><BrandingForm organization={selected} busy={updateBranding.isPending} onSubmit={branding => updateBranding.mutate({ organizationId: selected.id, ...branding })} /></DialogContent></Dialog><Dialog open={memberOpen} onOpenChange={setMemberOpen}><DialogTrigger asChild><Button variant="outline" className="border-white/10 bg-white/[0.04] text-white hover:bg-white/10"><MailPlus className="mr-2 h-4 w-4" />Add teammate</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Add or update a teammate</DialogTitle><DialogDescription>The email must belong to a Streamline user who has signed in at least once.</DialogDescription></DialogHeader><MemberForm busy={addMember.isPending} onSubmit={(email, role) => addMember.mutate({ organizationId: selected.id, email, role })} /></DialogContent></Dialog></div> : null}</div>
      <div className="mt-5 space-y-3">{members.isLoading ? <Skeleton className="h-24 rounded-xl bg-white/[0.05]" /> : members.data?.map(member => <article key={member.userId} className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><div className="flex items-center gap-2"><p className="truncate text-sm font-semibold text-white">{member.name || "Unnamed user"}</p>{member.role === "owner" ? <Crown className="h-3.5 w-3.5 text-amber-200" /> : null}</div><p className="mt-1 truncate text-xs text-slate-500">{member.email || "No email available"}</p></div><div className="flex items-center gap-2"><RoleBadge role={member.role as TeamRole} />{canManageMembers && member.role !== "owner" ? <><Select value={member.role} onValueChange={role => updateRole.mutate({ organizationId: selected.id, userId: member.userId, role: role as "manager" | "operator" | "viewer" })}><SelectTrigger className="h-8 w-[118px] border-white/10 bg-white/[0.04] text-xs text-slate-200"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="manager">Manager</SelectItem><SelectItem value="operator">Operator</SelectItem><SelectItem value="viewer">Viewer</SelectItem></SelectContent></Select><Button size="icon" variant="ghost" className="h-8 w-8 text-slate-400 hover:bg-rose-400/10 hover:text-rose-200" onClick={() => { if (window.confirm(`Remove ${member.name || "this member"}?`)) removeMember.mutate({ organizationId: selected.id, userId: member.userId }); }} aria-label={`Remove ${member.name || "member"}`}><Trash2 className="h-3.5 w-3.5" /></Button></> : null}</div></article>)}</div>
      <div className="mt-6 rounded-xl border border-sky-300/10 bg-sky-300/[0.05] p-4 text-sm leading-6 text-slate-300"><ShieldCheck className="mb-2 h-4 w-4 text-sky-200" /> <strong className="font-semibold text-sky-100">Permission model:</strong> owners manage membership and fleet embed analytics; managers and operators can add, edit, start, stop, and remove organization cameras; viewers can inspect the shared fleet and live previews only. Switch to this organization from the Cameras workspace to manage its fleet.</div>{canManageMembers ? <><AnalyticsRangeControls fromDate={analyticsFromDate} toDate={analyticsToDate} onFromDateChange={setAnalyticsFromDate} onToDateChange={setAnalyticsToDate} /><OwnerAnalytics organizationName={selected.name} range={analyticsRange} analytics={embedAnalytics} /></> : null}</> : null}</section>
    </div> : <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center"><div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-300/10 text-emerald-200"><Building2 className="h-6 w-6" /></div><h2 className="mt-5 text-lg font-semibold text-white">Create your first shared workspace</h2><p className="mt-2 max-w-md text-sm leading-6 text-slate-400">Organizations keep a shared fleet separate from personal cameras and let you assign each teammate a clear operational role.</p><Button className="mt-6 bg-emerald-300 text-slate-950 hover:bg-emerald-200" onClick={() => setCreateOpen(true)}><Building2 className="mr-2 h-4 w-4" />Create organization</Button></div>}
  </div>;
}

function OrganizationForm({ onSubmit, submitLabel, busy }: { onSubmit: (name: string) => void; submitLabel: string; busy?: boolean }) {
  const [name, setName] = useState("");
  const submit = (event: FormEvent) => { event.preventDefault(); if (name.trim().length >= 2) onSubmit(name.trim()); };
  return <form onSubmit={submit} className="space-y-4"><div className="space-y-2"><Label htmlFor="organization-name">Organization name</Label><Input id="organization-name" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={120} placeholder="Northstar Operations" required /></div><DialogFooter><Button type="submit" disabled={busy}>{busy ? "Creating…" : submitLabel}</Button></DialogFooter></form>;
}

function MemberForm({ onSubmit, busy }: { onSubmit: (email: string, role: "manager" | "operator" | "viewer") => void; busy?: boolean }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"manager" | "operator" | "viewer">("operator");
  const submit = (event: FormEvent) => { event.preventDefault(); onSubmit(email.trim(), role); };
  return <form onSubmit={submit} className="space-y-4"><div className="space-y-2"><Label htmlFor="member-email">Teammate email</Label><Input id="member-email" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="operator@example.com" required /></div><div className="space-y-2"><Label>Role</Label><Select value={role} onValueChange={value => setRole(value as "manager" | "operator" | "viewer")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="manager">Manager</SelectItem><SelectItem value="operator">Operator</SelectItem><SelectItem value="viewer">Viewer</SelectItem></SelectContent></Select></div><p className="text-xs leading-5 text-slate-400">{roleDescription[role]}</p><DialogFooter><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save teammate"}</Button></DialogFooter></form>;
}

function BrandingForm({ organization, onSubmit, busy }: { organization: { logoUrl?: string | null; brandPrimary?: string | null; brandAccent?: string | null }; onSubmit: (branding: { logoUrl: string | null; brandPrimary: string | null; brandAccent: string | null }) => void; busy?: boolean }) {
  const [logoUrl, setLogoUrl] = useState(organization.logoUrl ?? "");
  const [useColors, setUseColors] = useState(Boolean(organization.brandPrimary || organization.brandAccent));
  const [brandPrimary, setBrandPrimary] = useState(organization.brandPrimary ?? "#14B8A6");
  const [brandAccent, setBrandAccent] = useState(organization.brandAccent ?? "#99F6E4");
  const submit = (event: FormEvent) => { event.preventDefault(); onSubmit({ logoUrl: logoUrl.trim() || null, brandPrimary: useColors ? brandPrimary : null, brandAccent: useColors ? brandAccent : null }); };
  return <form onSubmit={submit} className="space-y-5"><div className="space-y-2"><Label htmlFor="brand-logo-url">Optional logo URL</Label><Input id="brand-logo-url" type="url" value={logoUrl} onChange={event => setLogoUrl(event.target.value)} placeholder="https://cdn.example.com/brand-mark.png" /><p className="text-xs leading-5 text-slate-400">Use a public HTTPS image URL. Leave blank to show the standard camera mark.</p></div><div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium text-white">Custom embed colors</p><p className="mt-1 text-xs text-slate-400">Apply organization colors to the secure player identity and live status accents.</p></div><Button type="button" variant={useColors ? "default" : "outline"} className={useColors ? "bg-emerald-300 text-slate-950 hover:bg-emerald-200" : "border-white/15 bg-transparent text-white"} onClick={() => setUseColors(value => !value)}>{useColors ? "Enabled" : "Disabled"}</Button></div>{useColors ? <div className="mt-4 grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="brand-primary">Primary color</Label><div className="flex gap-2"><Input id="brand-primary" type="color" value={brandPrimary} onChange={event => setBrandPrimary(event.target.value.toUpperCase())} className="h-10 w-14 p-1" /><Input value={brandPrimary} onChange={event => /^#[0-9a-fA-F]{0,6}$/.test(event.target.value) && setBrandPrimary(event.target.value.toUpperCase())} maxLength={7} aria-label="Primary color hex value" /></div></div><div className="space-y-2"><Label htmlFor="brand-accent">Accent color</Label><div className="flex gap-2"><Input id="brand-accent" type="color" value={brandAccent} onChange={event => setBrandAccent(event.target.value.toUpperCase())} className="h-10 w-14 p-1" /><Input value={brandAccent} onChange={event => /^#[0-9a-fA-F]{0,6}$/.test(event.target.value) && setBrandAccent(event.target.value.toUpperCase())} maxLength={7} aria-label="Accent color hex value" /></div></div></div> : null}</div><DialogFooter><Button type="submit" disabled={busy} className="bg-emerald-300 text-slate-950 hover:bg-emerald-200">{busy ? "Saving…" : "Save embed branding"}</Button></DialogFooter></form>;
}

type OwnerAnalyticsData = { totalViews: number; uniqueViewers: number; links: { cameraId: number; cameraName: string; embedVariant: string; totalViews: number; uniqueViewers: number; lastViewedAt: number }[]; dailyViews: { date: string; views: number }[]; cameraDailyViews: { cameraId: number; cameraName: string; dailyViews: { date: string; views: number }[] }[] };

const cameraTrendPalette = ["#38BDF8", "#A78BFA", "#34D399", "#FBBF24", "#FB7185", "#22D3EE", "#F472B6", "#A3E635"];

function DailyViewsTrend({ cameraDailyViews }: { cameraDailyViews: OwnerAnalyticsData["cameraDailyViews"] }) {
  const [selectedCameraIds, setSelectedCameraIds] = useState<number[]>([]);
  useEffect(() => { setSelectedCameraIds(current => { const available = new Set(cameraDailyViews.map(item => item.cameraId)); const kept = current.filter(id => available.has(id)); return kept.length ? kept : cameraDailyViews.slice(0, 4).map(item => item.cameraId); }); }, [cameraDailyViews]);
  const selectedSeries = cameraDailyViews.filter(item => selectedCameraIds.includes(item.cameraId));
  const chartData = useMemo(() => cameraDailyViews[0]?.dailyViews.map((point, index) => Object.assign({ date: point.date }, ...selectedSeries.map(series => ({ [`camera-${series.cameraId}`]: series.dailyViews[index]?.views ?? 0 })))) ?? [], [cameraDailyViews, selectedSeries]);
  const chartConfig = useMemo(() => Object.fromEntries(cameraDailyViews.map((series, index) => [`camera-${series.cameraId}`, { label: series.cameraName, color: cameraTrendPalette[index % cameraTrendPalette.length] }])) as ChartConfig, [cameraDailyViews]);
  const hasViews = selectedSeries.some(series => series.dailyViews.some(point => point.views > 0));
  const toggleCamera = (cameraId: number) => setSelectedCameraIds(current => current.includes(cameraId) ? current.filter(id => id !== cameraId) : [...current, cameraId]);
  return <div className="border-b border-white/[0.08] px-4 py-5"><div className="mb-4"><p className="text-sm font-semibold text-white">Daily embed views</p><p className="mt-1 text-xs text-slate-500">Compare selected cameras by aggregated authenticated opens per UTC day. Up to eight active cameras are available.</p></div>{cameraDailyViews.length ? <><div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Cameras shown in engagement trend">{cameraDailyViews.map((series, index) => { const selected = selectedCameraIds.includes(series.cameraId); return <button key={series.cameraId} type="button" aria-pressed={selected} onClick={() => toggleCamera(series.cameraId)} className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${selected ? "border-sky-300/35 bg-sky-300/10 text-sky-100" : "border-white/10 bg-white/[0.02] text-slate-500 hover:bg-white/[0.06] hover:text-slate-200"}`}><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: cameraTrendPalette[index % cameraTrendPalette.length] }} />{series.cameraName}</button>; })}</div>{selectedSeries.length ? hasViews ? <ChartContainer config={chartConfig} className="h-[240px] w-full"><LineChart data={chartData} margin={{ left: -20, right: 12, top: 10, bottom: 0 }}><CartesianGrid vertical={false} stroke="rgba(148,163,184,0.14)" /><XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={9} minTickGap={24} tickFormatter={value => value.slice(5)} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tickMargin={8} width={28} /><ChartTooltip cursor={{ stroke: "rgba(56,189,248,0.35)", strokeWidth: 1 }} content={<ChartTooltipContent labelFormatter={value => new Date(`${value}T00:00:00.000Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })} />} />{selectedSeries.map(series => <Line key={series.cameraId} type="monotone" dataKey={`camera-${series.cameraId}`} stroke={`var(--color-camera-${series.cameraId})`} strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />)}</LineChart></ChartContainer> : <div className="flex h-[180px] items-center justify-center rounded-lg border border-dashed border-white/[0.10] bg-white/[0.02] px-6 text-center text-sm leading-6 text-slate-500">No selected camera has secure embed opens in this date range.</div> : <div className="flex h-[180px] items-center justify-center rounded-lg border border-dashed border-white/[0.10] bg-white/[0.02] px-6 text-center text-sm leading-6 text-slate-500">Select at least one camera to compare engagement.</div>}</> : <div className="flex h-[180px] items-center justify-center rounded-lg border border-dashed border-white/[0.10] bg-white/[0.02] px-6 text-center text-sm leading-6 text-slate-500">No secure embed opens occurred in this selected date range.</div>}</div>;
}

function AnalyticsRangeControls({ fromDate, toDate, onFromDateChange, onToDateChange }: { fromDate: string; toDate: string; onFromDateChange: (value: string) => void; onToDateChange: (value: string) => void }) {
  return <div className="mt-6 flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 sm:flex-row sm:items-end"><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-white">Analytics date range</p><p className="mt-1 text-xs leading-5 text-slate-500">Dates use UTC and include the selected end date. The same range is used in the dashboard and CSV export.</p></div><div className="grid grid-cols-2 gap-3 sm:w-[340px]"><div className="space-y-1.5"><Label htmlFor="analytics-from" className="text-xs text-slate-400">From</Label><Input id="analytics-from" type="date" value={fromDate} max={toDate} onChange={event => onFromDateChange(event.target.value)} className="border-white/10 bg-white/[0.04] text-slate-100" /></div><div className="space-y-1.5"><Label htmlFor="analytics-to" className="text-xs text-slate-400">To</Label><Input id="analytics-to" type="date" value={toDate} min={fromDate} onChange={event => onToDateChange(event.target.value)} className="border-white/10 bg-white/[0.04] text-slate-100" /></div></div></div>;
}

function OwnerAnalytics({ organizationName, range, analytics }: { organizationName: string; range: { from: number; to: number }; analytics: { isLoading: boolean; error: unknown; data?: OwnerAnalyticsData } }) {
  if (analytics.isLoading) return <Skeleton className="mt-6 h-44 rounded-xl bg-white/[0.05]" />;
  if (analytics.error || !analytics.data) return <div className="mt-6 rounded-xl border border-rose-300/15 bg-rose-300/[0.06] p-4 text-sm text-rose-100">Fleet analytics could not be loaded.</div>;
  const data = analytics.data;
  const exportState = getFleetAnalyticsExportState(data.links.length);
  const downloadCsv = () => {
    if (!data.links.length) return toast.info("There is no fleet analytics data to export yet.");
    const exportFile = buildFleetAnalyticsCsv(organizationName, data.links, range);
    const url = URL.createObjectURL(new Blob([exportFile.content], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = exportFile.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast.success("Fleet analytics CSV downloaded");
  };
  return <section className="mt-6 overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.025]"><div className="flex flex-col justify-between gap-3 border-b border-white/[0.08] px-4 py-4 sm:flex-row sm:items-center"><div><div className="flex items-center gap-2"><BarChart3 className="h-4 w-4 text-emerald-300" /><h3 className="font-semibold text-white">Fleet embed analytics</h3></div><p className="mt-1 text-xs leading-5 text-slate-500">Aggregated authenticated player opens for this organization only. Viewer identities and RTSP data are not shown.</p></div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-sky-300/15 bg-sky-300/[0.08] px-2.5 py-1 text-xs font-semibold text-sky-100">{data.totalViews} opens</span><span className="rounded-full border border-violet-300/15 bg-violet-300/[0.08] px-2.5 py-1 text-xs font-semibold text-violet-100">{data.uniqueViewers} viewers</span><Button size="sm" variant="outline" onClick={downloadCsv} aria-label={exportState.ariaLabel} className="border-white/10 bg-white/[0.04] text-slate-100 hover:bg-white/[0.08]"><Download className="mr-1.5 h-3.5 w-3.5" />{exportState.label}</Button></div></div><DailyViewsTrend cameraDailyViews={data.cameraDailyViews} /><div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3 font-medium">Camera</th><th className="px-4 py-3 font-medium">Presentation</th><th className="px-4 py-3 font-medium">Opens</th><th className="px-4 py-3 font-medium">Viewers</th><th className="px-4 py-3 font-medium">Latest open</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{data.links.length ? data.links.map(link => <tr key={`${link.cameraId}-${link.embedVariant}`}><td className="px-4 py-3 font-medium text-white">{link.cameraName}</td><td className="px-4 py-3 text-xs text-slate-300">{formatEmbedVariant(link.embedVariant)}</td><td className="px-4 py-3 text-slate-200"><Eye className="mr-1.5 inline h-3.5 w-3.5 text-slate-500" />{link.totalViews}</td><td className="px-4 py-3 text-slate-300">{link.uniqueViewers}</td><td className="px-4 py-3 text-xs text-slate-500">{link.lastViewedAt ? new Date(link.lastViewedAt).toLocaleString() : "—"}</td></tr>) : <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">Views will appear once an authorized fleet embed is opened.</td></tr>}</tbody></table></div></section>;
}

function formatEmbedVariant(variant: string) {
  return variant.replaceAll("theme:", "").replaceAll("preset:", "").replaceAll("controls:", "controls ").replaceAll("|", " · ");
}
