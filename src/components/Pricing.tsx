import { useState } from "react";
import clsx from "clsx";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { Badge, Reveal, Section, SectionHead } from "./ui";

type Plan = {
  name: string;
  tagline: string;
  monthly: number;
  annual: number;
  cta: string;
  featured?: boolean;
  features: string[];
};

const plans: Plan[] = [
  {
    name: "Starter",
    tagline: "Try your first digital touchpoint.",
    monthly: 0,
    annual: 0,
    cta: "Start free",
    features: [
      "Free QR generator",
      "Digital business profile",
      "1 tool free trial",
      "Email support",
    ],
  },
  {
    name: "Growth",
    tagline: "For a busy single-location business.",
    monthly: 999,
    annual: 799,
    cta: "Start 14-day trial",
    featured: true,
    features: [
      "AI review help + private feedback",
      "QR menu with WhatsApp orders",
      "Digital loyalty cards",
      "TapQueue or appointments",
      "Priority WhatsApp support",
    ],
  },
  {
    name: "Scale",
    tagline: "For multi-outlet teams and chains.",
    monthly: 2499,
    annual: 1999,
    cta: "Talk to us",
    features: [
      "Everything in Growth",
      "All 10 tools unlocked",
      "Multiple outlets and staff",
      "NFC hardware credit",
      "Dedicated success manager",
      "Custom onboarding",
    ],
  },
];

const inr = (value: number) => `₹${value.toLocaleString("en-IN")}`;

export function Pricing() {
  const [annual, setAnnual] = useState(true);

  return (
    <Section id="pricing" ariaLabel="Pricing plans">
      <div className="container-x">
        <Reveal>
          <SectionHead
            align="center"
            eyebrow="Simple pricing"
            title={
              <>
                Start free. Upgrade only when{" "}
                <span className="text-silver-400">it pays for itself.</span>
              </>
            }
            description="No setup fee and no lock-in. Use the free tools for as long as you like, then upgrade when the extra features pay for themselves."
          />
        </Reveal>

        <Reveal delay={0.05}>
          <div className="mt-8 flex items-center justify-center gap-3">
            <span
              className={clsx(
                "text-[12.5px] font-semibold",
                annual ? "text-silver-500" : "text-white"
              )}
            >
              Monthly
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={annual}
              aria-label="Toggle annual billing"
              onClick={() => setAnnual((value) => !value)}
              className="group relative grid h-11 w-14 place-items-center"
            >
              <span className="relative block h-7 w-12 rounded-full border border-white/[0.12] bg-white/[0.06] transition group-hover:border-white/20">
                <span
                  className={clsx(
                    "absolute top-0.5 rounded-full bg-amber-500 shadow transition-transform",
                    annual ? "translate-x-[22px]" : "translate-x-0.5"
                  )}
                  style={{ height: 22, width: 22 }}
                />
              </span>
            </button>
            <span
              className={clsx(
                "text-[12.5px] font-semibold",
                annual ? "text-white" : "text-silver-500"
              )}
            >
              Annual
            </span>
            <Badge tone="green">Save 20%</Badge>
          </div>
        </Reveal>

        <div className="mt-10 grid gap-4 lg:grid-cols-3">
          {plans.map((plan, index) => {
            const price = annual ? plan.annual : plan.monthly;
            return (
              <Reveal key={plan.name} delay={index * 0.06} className="h-full">
                <div
                  className={clsx(
                    "relative flex h-full flex-col rounded-2xl border p-6 transition duration-300",
                    plan.featured
                      ? "border-amber-500/40 bg-gradient-to-b from-amber-500/[0.10] to-ink-800/70 shadow-amber"
                      : "border-white/10 bg-ink-800/50 hover:border-white/20"
                  )}
                >
                  {plan.featured ? (
                    <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-widest text-ink-950">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Most popular
                    </span>
                  ) : null}

                  <h3 className="font-display text-lg font-semibold text-white">
                    {plan.name}
                  </h3>
                  <p className="mt-1 text-[12.5px] text-silver-500">{plan.tagline}</p>

                  <div className="mt-5 flex items-end gap-1.5">
                    <span className="font-display text-4xl font-semibold tracking-tight text-white">
                      {inr(price)}
                    </span>
                    <span className="pb-1 text-[12px] text-silver-500">/month</span>
                  </div>
                  <p className="mt-1 text-[10.5px] text-silver-500">
                    {price === 0
                      ? "Free forever"
                      : annual
                        ? `Billed ${inr(price * 12)} yearly`
                        : "Billed monthly · cancel anytime"}
                  </p>

                  <ul className="mt-6 flex-1 space-y-2.5">
                    {plan.features.map((feature) => (
                      <li
                        key={feature}
                        className="flex items-start gap-2 text-[12.5px] text-silver-300"
                      >
                        <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
                          <Check className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
                        </span>
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <a
                    href="#start"
                    className={clsx(
                      "mt-7 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-bold transition",
                      plan.featured
                        ? "bg-amber-500 text-ink-950 hover:bg-amber-400"
                        : "border border-white/[0.12] bg-white/[0.03] text-silver-200 hover:border-white/20 hover:bg-white/[0.07]"
                    )}
                  >
                    {plan.cta}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              </Reveal>
            );
          })}
        </div>

        <Reveal delay={0.1}>
          <p className="mt-6 text-center text-[11.5px] text-silver-500">
            Prices exclude GST. Free tools stay free. Cancel or change plans anytime.
          </p>
        </Reveal>
      </div>
    </Section>
  );
}
