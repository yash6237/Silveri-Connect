import { reasons, trustPoints } from "../data";
import { Reveal, Section, SectionHead } from "./ui";

export function WhyUs() {
  return (
    <Section ariaLabel="Why Silveri Connect">
      <div className="container-x grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
        <div>
          <Reveal>
            <SectionHead
              eyebrow="Why Silveri Connect"
              title={
                <>
                  Powerful tools.{" "}
                  <span className="text-silver-400">Simple experience.</span>
                </>
              }
              description="Practical digital tools designed to improve everyday customer interactions — without adding tech work to your day."
            />
          </Reveal>

          <Reveal delay={0.08}>
            <ul className="mt-7 flex flex-wrap gap-2">
              {trustPoints.map((point) => {
                const Icon = point.icon;
                return (
                  <li
                    key={point.label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11.5px] font-medium text-silver-300"
                  >
                    <Icon className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    {point.label}
                  </li>
                );
              })}
            </ul>
          </Reveal>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {reasons.map((reason, index) => {
            const Icon = reason.icon;
            return (
              <Reveal key={reason.title} delay={index * 0.05} className="h-full">
                <div className="group flex h-full flex-col rounded-2xl border border-white/10 bg-ink-800/50 p-5 transition duration-300 hover:-translate-y-1 hover:border-amber-500/25 hover:bg-ink-800">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400 transition group-hover:border-amber-500/30 group-hover:bg-amber-500/10">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-[15px] font-semibold text-white">{reason.title}</h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-silver-400">
                    {reason.description}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </Section>
  );
}
