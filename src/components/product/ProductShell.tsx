import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

export function Brand({ label = "Reviews" }: { label?: string }) {
  return (
    <a href="/" className="group flex items-center gap-2.5" aria-label="Silveri Connect home">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-ink-800 ring-1 ring-white/10">
        <span className="h-5 w-5 rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] shadow-[inset_-3px_-4px_8px_rgba(0,0,0,0.45)]" />
        <span className="absolute h-3 w-8 -rotate-[24deg] rounded-[50%] border border-amber-500/80" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[14px] font-semibold tracking-tight text-white">
          Silveri <span className="text-silver-400">Connect</span>
        </span>
        <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.22em] text-silver-500">
          {label}
        </span>
      </span>
    </a>
  );
}

export function ProductShell({
  children,
  maxWidth = "max-w-5xl",
  label = "Reviews",
  showDemo = true,
}: {
  children: ReactNode;
  maxWidth?: string;
  label?: string;
  showDemo?: boolean;
}) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-ink-950">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(245,166,35,0.14),transparent_60%),radial-gradient(ellipse_70%_55%_at_85%_110%,rgba(234,228,216,0.06),transparent_65%),linear-gradient(180deg,#100c08_0%,#0b0805_50%,#080604_100%)]" />
        <div className="absolute inset-0 bg-grid opacity-60" />
      </div>

      <header className="relative z-10 mx-auto w-full max-w-6xl px-5 pt-5">
        <div className="flex items-center justify-between gap-3">
          <Brand label={label} />
          <div className="flex items-center gap-2">
            {showDemo ? (
              <a
                href="/demo"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-3 text-[11px] font-semibold text-amber-300 transition hover:border-amber-500/50 hover:bg-amber-500/[0.14]"
              >
                Demo
              </a>
            ) : null}
            <a
              href="/"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to site
            </a>
          </div>
        </div>
      </header>

      <main className={`relative z-10 mx-auto w-full ${maxWidth} flex-1 px-4 py-8 sm:px-5`}>
        {children}
      </main>

      <footer className="relative z-10 pb-8 text-center text-[10.5px] text-silver-600">
        Powered by{" "}
        <a href="/" className="font-semibold text-silver-400 hover:text-amber-300">
          Silveri Connect
        </a>
      </footer>
    </div>
  );
}
