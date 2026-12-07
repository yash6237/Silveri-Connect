import { useRef, useState } from "react";
import clsx from "clsx";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import { industries } from "../data";
import { Mockup } from "./Mockup";
import { Reveal, Section, SectionHead } from "./ui";

export function Industries() {
  const [active, setActive] = useState(industries[0].id);
  const current = industries.find((industry) => industry.id === active) ?? industries[0];
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const reduce = useReducedMotion();

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % industries.length;
    if (event.key === "ArrowLeft") next = (index - 1 + industries.length) % industries.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = industries.length - 1;
    const nextId = industries[next].id;
    setActive(nextId);
    tabRefs.current[nextId]?.focus();
  };

  return (
    <Section id="industries" ariaLabel="Industries served">
      <div className="container-x">
        <Reveal>
          <SectionHead
            eyebrow="Built for Indian businesses"
            title={
              <>
                Made for restaurants, salons, clinics,{" "}
                <span className="text-silver-400">shops and professionals.</span>
              </>
            }
            description="Pick the customer engagement tools that fit your business, your team and the way your customers already interact with you."
          />
        </Reveal>

        <Reveal delay={0.05}>
          <div
            role="tablist"
            aria-label="Choose your business type"
            className="no-scrollbar mt-8 flex gap-2 overflow-x-auto pb-1"
          >
            {industries.map((industry, index) => {
              const Icon = industry.icon;
              const selected = industry.id === active;
              return (
                <button
                  key={industry.id}
                  ref={(el) => {
                    tabRefs.current[industry.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${industry.id}`}
                  aria-selected={selected}
                  aria-controls={`panel-${industry.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActive(industry.id)}
                  onKeyDown={(event) => onKeyDown(event, index)}
                  className={clsx(
                    "inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-[12.5px] font-semibold transition",
                    selected
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                      : "border-white/10 bg-white/[0.03] text-silver-300 hover:border-white/20 hover:bg-white/[0.06]"
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {industry.name}
                </button>
              );
            })}
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <div
            key={current.id}
            role="tabpanel"
            id={`panel-${current.id}`}
            aria-labelledby={`tab-${current.id}`}
            tabIndex={0}
            className="mt-5 outline-none"
          >
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={reduce ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="panel grid items-center gap-6 p-5 sm:p-7 lg:grid-cols-[1.1fr_0.9fr]"
            >
              <div>
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-silver-500">
                  <current.icon className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  {current.name}
                </div>
                <p className="mt-3 text-lg font-medium leading-relaxed text-silver-200 sm:text-xl">
                  {current.summary}
                </p>

                <ul className="mt-5 flex flex-wrap gap-2">
                  {current.tools.map((tool) => (
                    <li
                      key={tool}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11.5px] text-silver-300"
                    >
                      <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      {tool}
                    </li>
                  ))}
                </ul>

                <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-3">
                  <div>
                    <div className="font-display text-3xl font-semibold text-white">
                      {current.metric.value}
                    </div>
                    <div className="text-[11px] text-silver-500">{current.metric.label}</div>
                  </div>
                  <a
                    href="#start"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-[12.5px] font-bold text-ink-950 transition hover:bg-amber-400"
                  >
                    Start free <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div className="relative">
                <Mockup kind={current.mockup} className="h-56 sm:h-64" />
                <div className="absolute -bottom-3 left-4 rounded-xl border border-white/10 bg-ink-800/90 px-3 py-2 shadow-glow backdrop-blur">
                  <div className="text-[9px] uppercase tracking-widest text-silver-500">
                    Outcome
                  </div>
                  <div className="text-sm font-semibold text-white">
                    {current.metric.value}{" "}
                    <span className="text-[10px] font-normal text-silver-500">
                      {current.metric.label}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}
