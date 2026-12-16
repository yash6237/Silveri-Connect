import { ArrowLeft } from "lucide-react";

export function PlaceholderPage({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <main className="min-h-screen bg-[#07090c] px-5 py-16 text-white">
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-white/[0.03] p-8">
        <a href="/" className="inline-flex items-center gap-2 text-sm text-silver-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to home
        </a>
        <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">Silveri Connect</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-silver-300">{subtitle}</p>
        <p className="mt-8 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-100">
          Placeholder page (client content pending).
        </p>
      </div>
    </main>
  );
}
