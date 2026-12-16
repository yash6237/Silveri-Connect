import { ArrowRight, Building2, ShieldCheck, UserRound } from "lucide-react";
import { ProductShell } from "./ProductShell";

const OPTIONS = [
  {
    href: "/admin",
    label: "Admin login",
    description: "Manage every business, plan, QR code and review from the super-admin console.",
    icon: ShieldCheck,
    tone: "border-amber-500/30 bg-amber-500/[0.08] text-amber-400",
  },
  {
    href: "/owner/login",
    label: "Owner login",
    description: "Sign in with your business email and password to open your own dashboard.",
    icon: UserRound,
    tone: "border-emerald-500/30 bg-emerald-500/[0.08] text-emerald-400",
  },
] as const;

export function LoginPage() {
  return (
    <ProductShell maxWidth="max-w-2xl" label="Sign in">
      <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-8">
        <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
          <Building2 className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-semibold text-white">Sign in to Silveri</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-silver-400">
          Choose how you want to continue. Each option opens its own login page.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <a
                key={option.href}
                href={option.href}
                className="group flex h-full flex-col rounded-2xl border border-white/10 bg-ink-950/50 p-5 transition hover:border-white/25 hover:bg-ink-950/80"
              >
                <span className={`grid h-10 w-10 place-items-center rounded-xl border ${option.tone}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-[15px] font-semibold text-white">{option.label}</h2>
                <p className="mt-1.5 flex-1 text-[12px] leading-relaxed text-silver-400">
                  {option.description}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-amber-300 transition group-hover:text-amber-200">
                  Continue
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </a>
            );
          })}
        </div>

        <p className="mt-6 text-center text-[11.5px] text-silver-500">
          New business?{" "}
          <a href="/signup" className="font-semibold text-amber-300 hover:text-amber-200">
            Create an account
          </a>
        </p>
      </div>
    </ProductShell>
  );
}
