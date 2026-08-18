import React from "react";
import { startLogin } from "@/const";
import { Button } from "@/components/ui/button";
import { Building2, CheckCircle2, ChevronRight, ShieldCheck, UsersRound } from "lucide-react";

export const organizationSignInHighlights = [
  { icon: Building2, title: "One fleet, one workspace", detail: "Create an organization to manage shared cameras, secure embeds, and branding in one place." },
  { icon: UsersRound, title: "Purpose-built team access", detail: "Invite signed-in teammates as managers, operators, or viewers with scoped permissions." },
  { icon: ShieldCheck, title: "Owner-controlled billing", detail: "The organization owner selects the plan and governs active-camera capacity for shared fleets." },
] as const;

export function OrganizationSignInPanel() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#061112] px-5 py-7 text-slate-100 sm:px-8 lg:px-12">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_16%,rgba(49,196,171,0.17),transparent_34%),radial-gradient(circle_at_86%_82%,rgba(48,112,156,0.2),transparent_36%)]" />
      <div className="relative mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-6xl flex-col rounded-[2rem] border border-white/10 bg-[#0a1a1c]/90 shadow-2xl shadow-black/35 lg:grid lg:grid-cols-[1.1fr_0.9fr]">
        <section className="flex flex-col justify-between border-b border-white/10 p-7 sm:p-10 lg:border-b-0 lg:border-r lg:p-14">
          <div>
            <div className="mb-14 flex items-center gap-3 text-sm font-semibold tracking-[0.18em] text-emerald-300">
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-emerald-300/25 bg-emerald-300/10"><Building2 className="h-4 w-4" /></span>
              STREAMLINE ORGANIZATIONS
            </div>
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300/80">Secure shared camera operations</p>
            <h1 className="max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">Sign in to your organization workspace.</h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">Manage your shared camera fleet, collaborate with approved teammates, and keep billing and access under the organization owner’s control.</p>
          </div>
          <div className="mt-12 flex flex-wrap gap-3 text-sm text-slate-300">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-4 py-2"><CheckCircle2 className="h-4 w-4 text-emerald-300" /> Existing members sign in with their portal account</span>
          </div>
        </section>

        <section className="flex flex-col justify-center p-7 sm:p-10 lg:p-14">
          <div className="mx-auto w-full max-w-md">
            <p className="text-sm font-semibold text-slate-100">Organization member access</p>
            <p className="mt-2 text-sm leading-6 text-slate-400">Use your secure Streamline account to access every organization where an owner has granted you a role.</p>
            <Button onClick={() => startLogin()} size="lg" className="mt-7 h-13 w-full bg-emerald-300 text-slate-950 shadow-lg shadow-emerald-300/10 hover:bg-emerald-200">
              Continue securely <ChevronRight className="ml-2 h-4 w-4" />
            </Button>
            <div className="my-9 h-px bg-white/10" />
            <div className="space-y-5">
              {organizationSignInHighlights.map(({ icon: Icon, title, detail }) => (
                <div key={title} className="flex gap-3">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-emerald-300"><Icon className="h-4 w-4" /></span>
                  <div><h2 className="text-sm font-medium text-slate-100">{title}</h2><p className="mt-1 text-sm leading-5 text-slate-400">{detail}</p></div>
                </div>
              ))}
            </div>
            <p className="mt-9 rounded-xl border border-white/10 bg-white/[0.035] px-4 py-3 text-xs leading-5 text-slate-400">New to an organization? Ask its owner to add the email address used for your Streamline account. Organization owners manage plans and shared-fleet billing from the portal.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
