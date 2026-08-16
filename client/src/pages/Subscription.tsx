import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import { Activity, ArrowUpRight, Check, CreditCard, RadioTower } from "lucide-react";
import { toast } from "sonner";

const plans = [
  { key: "starter", name: "Starter", detail: "For a focused camera workspace", limit: "2 active cameras", accent: "border-white/10" },
  { key: "studio", name: "Studio", detail: "For teams with growing coverage", limit: "6 active cameras", accent: "border-emerald-300/40 bg-emerald-300/[0.045]" },
  { key: "scale", name: "Scale", detail: "For managed multi-site operations", limit: "20 active cameras", accent: "border-white/10" },
] as const;

export default function Subscription() {
  const { data, isLoading } = trpc.billing.summary.useQuery();
  if (isLoading || !data) return <div className="mx-auto max-w-6xl space-y-6"><Skeleton className="h-20 bg-white/[0.05]" /><div className="grid gap-4 md:grid-cols-3">{plans.map(plan => <Skeleton key={plan.key} className="h-72 bg-white/[0.05]" />)}</div></div>;
  const current = data.subscription.planKey;
  return <div className="mx-auto max-w-6xl space-y-8 pb-10"><section className="border-b border-white/10 pb-7"><div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300"><CreditCard className="h-3.5 w-3.5" /> Usage-aware plans</div><h1 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">Subscription</h1><p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Plans enforce active-stream capacity while the platform measures operational usage without exposing camera content.</p></section>
    <section className="grid gap-4 md:grid-cols-3"><UsageCard icon={RadioTower} label="Active camera allowance" value={`${data.planLimits[current]}`} detail={`on ${current}`} /><UsageCard icon={Activity} label="Stream starts this month" value={`${data.usage.startsThisMonth}`} detail="measured in UTC" /><UsageCard icon={CreditCard} label="Active stream minutes" value={`${data.usage.activeMinutesThisMonth}`} detail="recorded on media activation" /></section>
    <section className="grid gap-4 lg:grid-cols-3">{plans.map(plan => <article key={plan.key} className={`rounded-2xl border p-6 ${plan.accent}`}><div className="flex items-start justify-between"><div><h2 className="font-display text-xl font-semibold text-white">{plan.name}</h2><p className="mt-2 text-sm leading-6 text-slate-400">{plan.detail}</p></div>{current === plan.key && <Badge className="border-emerald-300/30 bg-emerald-300/10 text-emerald-200">Current</Badge>}</div><div className="mt-7 border-y border-white/[0.08] py-4"><p className="text-lg font-semibold text-white">{plan.limit}</p><p className="mt-1 text-xs text-slate-500">Concurrent RTSP-to-HLS sessions</p></div><ul className="mt-5 space-y-3 text-sm text-slate-300"><li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-300" />Private source ownership</li><li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-300" />Live HLS playback</li><li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-300" />Usage visibility</li></ul><Button variant={current === plan.key ? "outline" : "default"} className="mt-7 w-full border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white" disabled={current === plan.key} onClick={() => toast("Billing activation required")}>{current === plan.key ? "Current plan" : <>Select plan <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" /></>}</Button></article>)}</section>
    {!data.billingEnabled && <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.07] px-5 py-4 text-sm leading-6 text-amber-100">Plan visibility and usage controls are active. Checkout will be enabled after the Stripe sandbox is claimed and production price identifiers are configured.</div>}
  </div>;
}

function UsageCard({ icon: Icon, label, value, detail }: { icon: typeof Activity; label: string; value: string; detail: string }) { return <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-5"><Icon className="h-4 w-4 text-emerald-300" /><p className="mt-5 text-xs font-medium text-slate-400">{label}</p><p className="mt-2 font-display text-3xl font-semibold text-white">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>; }
