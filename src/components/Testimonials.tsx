import { ArrowRight, Mail, Quote } from "lucide-react";
import { Reveal, Section, SectionHead } from "./ui";

const scenarios = [
  {
    label: "Café · Pune",
    tag: "Review flow",
    tone: "from-amber-300 to-amber-600",
    body:
      "A guest scans the table QR, picks a star rating, then chooses Google or a private note to the owner. No app, no account, and no rating is blocked.",
    tools: ["AI Review Assistant", "QR Menu"],
  },
  {
    label: "Salon · Mumbai",
    tag: "Queue flow",
    tone: "from-silver-200 to-silver-500",
    body:
      "A walk-in takes a token from the same QR stand, watches the live waiting count, and hears their token called from one counter screen.",
    tools: ["TapQueue"],
  },
  {
    label: "Clinic · Nagpur",
    tag: "Privacy",
    tone: "from-[#d9b06a] to-[#8a5525]",
    body:
      "The public page shows a token and the first initial only. Full names and phone numbers stay inside the owner console.",
    tools: ["TapQueue", "Private Feedback Inbox"],
  },
];

const proofPoints = ["No app required", "Free to start", "Made for India"];

export function Testimonials() {
  return (
    <Section id="stories" ariaLabel="Example workflows and contact">
      <div className="container-x">
        <Reveal>
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <SectionHead
              eyebrow="Example workflows"
              title={
                <>
                  What a 30-second <span className="text-silver-400">visit looks like.</span>
                </>
              }
              description="Illustrative examples of the live review, queue and menu flows — not customer quotes. Open the demo to try each one yourself."
            />
            <div className="flex flex-wrap gap-2">
              {proofPoints.map((point) => (
                <span
                  key={point}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-silver-400"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  {point}
                </span>
              ))}
            </div>
          </div>
        </Reveal>

        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {scenarios.map((scenario, index) => (
            <Reveal key={scenario.label} delay={index * 0.05} className="h-full">
              <figure className="group flex h-full flex-col rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.045] to-white/[0.015] p-5 transition duration-300 hover:-translate-y-1 hover:border-amber-500/25">
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-300">
                    {scenario.tag}
                  </span>
                  <Quote className="h-5 w-5 text-white/15" aria-hidden="true" />
                </div>

                <blockquote className="mt-4 flex-1 text-[13.5px] leading-relaxed text-silver-300">
                  {scenario.body}
                </blockquote>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {scenario.tools.map((tool) => (
                    <span
                      key={tool}
                      className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-silver-400"
                    >
                      {tool}
                    </span>
                  ))}
                </div>

                <figcaption className="mt-5 flex items-center gap-3 border-t border-white/[0.07] pt-4">
                  <span
                    className={`h-2 w-2 rounded-full bg-gradient-to-br ${scenario.tone}`}
                    aria-hidden="true"
                  />
                  <div className="text-[12px] font-semibold text-white">{scenario.label}</div>
                  <span className="ml-auto text-[10px] uppercase tracking-[0.12em] text-silver-600">
                    Example
                  </span>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.08}>
          <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-amber-500/20 bg-gradient-to-r from-amber-500/[0.1] via-ink-800/60 to-ink-900/60 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <h3 className="text-lg font-semibold text-white">
                Want to talk through your business workflow?
              </h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-silver-400">
                We will tell you which tool will make the biggest difference first.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <a
                href="mailto:hello@silvericonnect.in?subject=Silveri%20Connect%20enquiry"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 text-sm font-semibold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.08]"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                Email us
              </a>
              <a
                href="#start"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-bold text-ink-950 shadow-amber transition hover:bg-amber-400"
              >
                Start free
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}
