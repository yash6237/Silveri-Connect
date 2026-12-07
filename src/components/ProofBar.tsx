import { marqueeTools, stats } from "../data";

export function ProofBar() {
  return (
    <section
      aria-label="Trust and product highlights"
      className="relative border-y border-white/[0.06] bg-ink-850/60"
    >
      <div className="mask-edges overflow-hidden py-3.5">
        <div className="flex w-max animate-marquee items-center gap-8 whitespace-nowrap will-change-transform">
          {[0, 1].map((repeat) => (
            <div
              key={repeat}
              className="flex items-center gap-8"
              aria-hidden={repeat === 1 ? "true" : undefined}
            >
              {marqueeTools.map((tool) => (
                <span
                  key={`${tool}-${repeat}`}
                  className="flex items-center gap-8 text-[12px] font-medium tracking-wide text-silver-500"
                >
                  {tool}
                  <span className="h-1 w-1 rounded-full bg-amber-500/60" aria-hidden="true" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="container-x">
        <dl className="grid grid-cols-2 gap-y-6 py-7 sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-white/[0.06] lg:gap-y-0">
          {stats.map((stat) => (
            <div key={stat.label} className="px-2 text-center lg:px-4">
              <dt className="sr-only">{stat.label}</dt>
              <dd className="font-display text-2xl font-semibold text-white sm:text-3xl">
                {stat.value}
              </dd>
              <dd className="mt-1 text-[11.5px] text-silver-500">{stat.label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
