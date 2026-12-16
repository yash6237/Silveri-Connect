import clsx from "clsx";
import { ArrowUpRight } from "lucide-react";
import { coreProductIds, goals } from "../data";
import { Mockup } from "./Mockup";
import { Reveal, Section, SectionHead } from "./ui";

export function Goals() {
  return (
    <Section id="solutions" ariaLabel="Solutions by goal">
      <div className="container-x">
        <Reveal>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <SectionHead
              eyebrow="Start with your goal"
              title={
                <>
                  What do you want to <span className="text-silver-400">improve?</span>
                </>
              }
              description="Choose what matters most. Silveri Connect has a practical digital tool designed around it — start with one, add more as you grow."
            />
            <a
              href="#products"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 text-sm font-semibold text-amber-400 transition hover:text-amber-300"
            >
              Explore all 4 products
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </Reveal>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {goals.filter((g) => coreProductIds.includes(g.productId)).map((goal, index) => {
            const Icon = goal.icon;
            const feature = index === 0;
            return (
              <Reveal
                key={goal.id}
                delay={index * 0.04}
                className={clsx("h-full", feature && "sm:col-span-2 lg:col-span-2")}
              >
                <a
                  href={`#product-${goal.productId}`}
                  className={clsx(
                    "group flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-800/60 p-4 transition duration-300 hover:-translate-y-1 hover:border-amber-500/25 hover:bg-ink-800",
                    feature && "sm:flex-row sm:items-center sm:gap-5"
                  )}
                >
                  <div className={clsx("relative", feature && "sm:w-1/2")}>
                    <Mockup
                      kind={goal.mockup}
                      className={feature ? "h-44 sm:h-52" : "h-36"}
                    />
                  </div>
                  <div className={clsx("mt-4 flex flex-1 flex-col", feature && "sm:mt-0")}>
                    <div className="flex items-center gap-2">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-amber-400">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h3 className="text-[15px] font-semibold text-white">{goal.title}</h3>
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-silver-400">
                      {goal.description}
                    </p>
                    <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-silver-300 transition group-hover:text-amber-300">
                      See the tool
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </a>
              </Reveal>
            );
          })}
        </div>
      </div>
    </Section>
  );
}
