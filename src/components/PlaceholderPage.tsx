import { ArrowRight } from "lucide-react";
import { ProductShell } from "./product/ProductShell";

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
    <ProductShell maxWidth="max-w-3xl" label="Silveri">
      <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">Silveri Connect</p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-white sm:text-4xl">{title}</h1>
        <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-silver-300 sm:text-[15px]">{subtitle}</p>

        {points && points.length > 0 ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {points.map((point) => (
              <div key={point.title} className="rounded-2xl border border-white/10 bg-ink-950/55 p-4">
                <h2 className="text-sm font-semibold text-white">{point.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-silver-300">{point.text}</p>
              </div>
            ))}
          </div>
        ) : null}

        {ctaLabel && ctaHref ? (
          <a
            href={ctaHref}
            className="mt-8 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-ink-950 transition hover:bg-amber-400"
          >
            {ctaLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        ) : null}

        {note ? (
          <p className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-silver-300">
            {note}
          </p>
        ) : null}
      </div>
    </ProductShell>
  );
}
