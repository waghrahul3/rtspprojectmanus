import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import { Activity, ArrowUpRight, Check, CreditCard, RadioTower } from "lucide-react";
import { toast } from "sonner";

export default function Subscription() {
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.billing.summary.useQuery();
  const checkout = trpc.billing.createCheckout.useMutation({
    onSuccess: ({ url }) => {
      toast.success("Opening Stripe Checkout");
      window.open(url, "_blank", "noopener,noreferrer");
    },
    onError: error => toast.error(error.message),
  });
  const portal = trpc.billing.createPortal.useMutation({
    onSuccess: ({ url }) => {
      toast.success("Opening billing portal");
      window.open(url, "_blank", "noopener,noreferrer");
      utils.billing.summary.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  if (isLoading || !data) return <div className="mx-auto max-w-6xl space-y-6"><Skeleton className="h-20 bg-white/[0.05]" /><div className="grid gap-4 md:grid-cols-3">{[1, 2, 3].map(plan => <Skeleton key={plan} className="h-72 bg-white/[0.05]" />)}</div></div>;
  const current = data.subscription.planKey;
  const currentPlan = data.currentPlan;
  return <div className="mx-auto max-w-6xl space-y-8 pb-10"><section className="border-b border-white/10 pb-7"><div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300"><CreditCard className="h-3.5 w-3.5" /> Usage-aware plans</div><h1 className="font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">Subscription</h1><p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">Plans enforce active-stream capacity while the platform measures operational usage without exposing camera content.</p></section>
    <section className="grid gap-4 md:grid-cols-3"><UsageCard icon={RadioTower} label="Active camera allowance" value={`${currentPlan?.cameraAllowance ?? 0}`} detail={`on ${currentPlan?.name ?? current}`} /><UsageCard icon={Activity} label="Stream starts this month" value={`${data.usage.startsThisMonth}`} detail="measured in UTC" /><UsageCard icon={CreditCard} label="Active stream minutes" value={`${data.usage.activeMinutesThisMonth}`} detail="recorded on media activation" /></section>
    <section className="rounded-xl border border-sky-300/20 bg-sky-300/[0.07] px-5 py-4 text-sm leading-6 text-sky-100">If you own an organization, your selected plan governs the active-camera capacity for the shared fleets you own. Team members use the organization’s entitlement; only the owner manages its billing.</section>
    <section className="grid gap-4 lg:grid-cols-3">{data.plans.map(plan => <article key={plan.planKey} className={`rounded-2xl border p-6 ${plan.isRecommended ? "border-emerald-300/40 bg-emerald-300/[0.045]" : "border-white/10"}`}><div className="flex items-start justify-between"><div><h2 className="font-display text-xl font-semibold text-white">{plan.name}</h2><p className="mt-2 text-sm leading-6 text-slate-400">{plan.description}</p></div>{current === plan.planKey ? <Badge className="border-emerald-300/30 bg-emerald-300/10 text-emerald-200">Current</Badge> : plan.isRecommended ? <Badge className="border-sky-300/30 bg-sky-300/10 text-sky-100">Recommended</Badge> : null}</div><div className="mt-7 border-y border-white/[0.08] py-4"><p className="text-lg font-semibold text-white">{new Intl.NumberFormat(undefined, { style: "currency", currency: plan.currency }).format(plan.monthlyPriceCents / 100)} / month</p><p className="mt-1 text-xs text-slate-500">{plan.cameraAllowance} concurrent RTSP-to-HLS sessions</p></div><ul className="mt-5 space-y-3 text-sm text-slate-300">{plan.featureBullets.map(feature => <li key={feature} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-300" />{feature}</li>)}</ul><Button variant={current === plan.planKey ? "outline" : "default"} className="mt-7 w-full border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white" disabled={!data.billingEnabled || !plan.stripePriceId || checkout.isPending || current === plan.planKey} onClick={() => checkout.mutate({ planKey: plan.planKey })}>{current === plan.planKey ? "Current plan" : !plan.stripePriceId ? "Billing setup pending" : checkout.isPending ? "Preparing checkout…" : <>Select plan <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" /></>}</Button></article>)}</section>
    <section className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm leading-6 text-slate-400">Use Stripe’s secure portal to update payment methods, invoices, and an active subscription.</p><Button variant="outline" className="border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white" disabled={!data.subscription.stripeSubscriptionId || portal.isPending} onClick={() => portal.mutate()}>{portal.isPending ? "Opening portal…" : "Manage billing"}</Button></section>
    {!data.billingEnabled && <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.07] px-5 py-4 text-sm leading-6 text-amber-100">Plan visibility and usage controls are active. Checkout will be enabled after the Stripe sandbox is claimed and test price identifiers are configured.</div>}
    {data.billingEnabled && <div className="rounded-xl border border-sky-300/20 bg-sky-300/[0.07] px-5 py-4 text-sm leading-6 text-sky-100">Test sandbox active. Checkout opens in a new tab and uses Stripe’s test payment flow.</div>}
  </div>;
}

function UsageCard({ icon: Icon, label, value, detail }: { icon: typeof Activity; label: string; value: string; detail: string }) { return <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-5"><Icon className="h-4 w-4 text-emerald-300" /><p className="mt-5 text-xs font-medium text-slate-400">{label}</p><p className="mt-2 font-display text-3xl font-semibold text-white">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>; }
