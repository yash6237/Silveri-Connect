import { ArrowLeft, ArrowRight } from "lucide-react";

type Props = {
  title: string;
  subtitle: string;
  points?: { title: string; text: string }[];
  ctaLabel?: string;
  ctaHref?: string;
  note?: string;
};

export function PlaceholderPage({ title, subtitle, points, ctaLabel, ctaHref, note }: Props) {
  return (
    <main className="min-h-screen bg-[#07090c] px-5 py-16 text-white">
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-white/[0.03] p-8">
        <a href="/" className="inline-flex items-center gap-2 text-sm text-silver-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to home
        </a>
        <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">Silveri Connect</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-silver-300">{subtitle}</p>

        {points && points.length > 0 ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {points.map((point) => (
              <div key={point.title} className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <h2 className="text-sm font-semibold text-white">{point.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-silver-300">{point.text}</p>
              </div>
            ))}
          </div>
        ) : null}

        {ctaLabel && ctaHref ? (
          <a
            href={ctaHref}
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-amber-400 px-5 py-2.5 text-sm font-semibold text-black hover:bg-amber-300"
          >
            {ctaLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        ) : null}

        {note ? (
          <p className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-silver-300">
            {note}
          </p>
        ) : null}
      </div>
    </main>
  );
}
