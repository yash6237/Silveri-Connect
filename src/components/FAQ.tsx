import { useState } from "react";
import clsx from "clsx";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { faqs } from "../data";
import { Reveal, Section, SectionHead } from "./ui";

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <Section id="faq" ariaLabel="Frequently asked questions">
      <div className="container-x grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
        <div>
          <Reveal>
            <SectionHead
              eyebrow="FAQ"
              title={
                <>
                  Questions,{" "}
                  <span className="text-silver-400">answered simply.</span>
                </>
              }
              description="Everything you need to know before you start. Still unsure? Talk to us — we will help you pick the right first tool."
            />
          </Reveal>

          <Reveal delay={0.08}>
            <div className="mt-7 rounded-2xl border border-white/10 bg-ink-800/50 p-5">
              <p className="text-sm font-semibold text-white">Still have a question?</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-silver-400">
                Tell us about your business and we will suggest the shortest path to your
                first result.
              </p>
              <a
                href="#start"
                className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-3.5 text-[12.5px] font-semibold text-silver-200 transition hover:border-amber-500/30 hover:text-amber-300"
              >
                Book a demo
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </Reveal>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, index) => {
            const isOpen = open === index;
            return (
              <Reveal key={faq.question} delay={index * 0.03}>
                <div
                  className={clsx(
                    "overflow-hidden rounded-xl border transition-colors",
                    isOpen
                      ? "border-amber-500/25 bg-ink-800/80"
                      : "border-white/10 bg-ink-800/40 hover:border-white/20"
                  )}
                >
                  <h3>
                    <button
                      type="button"
                      id={`faq-btn-${index}`}
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${index}`}
                      onClick={() => setOpen(isOpen ? null : index)}
                      className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    >
                      <span className="text-[13.5px] font-semibold text-silver-100">
                        {faq.question}
                      </span>
                      <span
                        className={clsx(
                          "grid h-7 w-7 shrink-0 place-items-center rounded-full border transition",
                          isOpen
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                            : "border-white/10 bg-white/[0.04] text-silver-400"
                        )}
                      >
                        {isOpen ? (
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </span>
                    </button>
                  </h3>
                  <div
                    id={`faq-panel-${index}`}
                    role="region"
                    aria-labelledby={`faq-btn-${index}`}
                    hidden={!isOpen}
                    className="px-5 pb-4"
                  >
                    <p className="text-[12.5px] leading-relaxed text-silver-400">
                      {faq.answer}
                    </p>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </Section>
  );
}
