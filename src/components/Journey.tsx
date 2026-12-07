import { journey } from "../data";
import { Reveal, Section, SectionHead } from "./ui";

export function Journey() {
  return (
    <Section id="journey" ariaLabel="Customer journey" className="overflow-hidden">
      <div className="container-x">
        <Reveal>
          <SectionHead
            align="center"
            eyebrow="Customer journey"
            title={
              <>
                Connect every step of the{" "}
                <span className="text-silver-400">customer journey.</span>
              </>
            }
            description="From the first scan to the next visit, bring useful digital touchpoints together."
          />
        </Reveal>

        <div className="relative mt-12">
          <div
            aria-hidden="true"
            className="absolute left-0 right-0 top-[42px] hidden h-px bg-gradient-to-r from-transparent via-white/[0.15] to-transparent lg:block"
          />
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {journey.map((step, index) => {
              const Icon = step.icon;
              return (
                <Reveal key={step.id} as="li" delay={index * 0.06} className="h-full">
                  <div className="group relative flex h-full flex-col rounded-2xl border border-white/10 bg-ink-800/50 p-5 transition duration-300 hover:border-amber-500/25 hover:bg-ink-800">
                    <div className="flex items-center gap-2.5">
                      <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/[0.12] bg-ink-900 text-amber-400">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                        <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-amber-500 text-[8px] font-bold text-ink-950">
                          {index + 1}
                        </span>
                      </span>
                      <div>
                        <div className="text-[9.5px] uppercase tracking-[0.16em] text-silver-500">
                          {step.subtitle}
                        </div>
                        <h3 className="text-[15px] font-semibold text-white">{step.title}</h3>
                      </div>
                    </div>
                    <p className="mt-3 text-[12.5px] leading-relaxed text-silver-400">
                      {step.description}
                    </p>
                  </div>
                </Reveal>
              );
            })}
          </ol>
        </div>

        <Reveal delay={0.1}>
          <div className="mt-8 flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3.5 text-center">
            <span className="hidden h-2 w-2 rounded-full bg-amber-500 sm:block" aria-hidden="true" />
            <p className="text-[13px] text-silver-400">
              One account. One dashboard. Every tool speaks to the next.
            </p>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}
