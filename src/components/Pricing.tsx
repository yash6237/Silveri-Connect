import { ArrowRight, Check, Sparkles } from "lucide-react";
import { useState } from "react";
import { Badge, Reveal, Section, SectionHead } from "./ui";

const inr = (value: number) => `Rs ${value.toLocaleString("en-IN")}`;

const growthFeatures = [
  "AI review assistant + private feedback",
  "QR digital menu (browse/share, no app)",
  "Digital rewards / loyalty cards",
  "Waiting queue with live tokens",
  "Priority WhatsApp support",
];

const scaleFeatures = [
  "Everything in Growth",
  "Multiple outlets and staff logins",
  "Multi-outlet onboarding support",
  "Custom onboarding",
  "Dedicated success manager",
];

const starterCombos = [
  { id: "combo-a", name: "Combo A", items: "QR Review + Digital Menu", product: "combo-a" },
  { id: "combo-b", name: "Combo B", items: "Digital Rewards + Waiting Queue", product: "combo-b" },
] as const;

export function Pricing() {
  const [combo, setCombo] = useState<(typeof starterCombos)[number]["id"]>("combo-a");
  const selected = starterCombos.find((c) => c.id === combo) ?? starterCombos[0];

  return (
    <Section id="pricing" ariaLabel="Pricing plans">
      <div className="container-x">
        <Reveal>
          <SectionHead
            align="center"
            eyebrow="Simple pricing"
            title={
              <>
                Start with the essentials.{" "}
                <span className="text-silver-400">Add only what you need.</span>
              </>
            }
            description="No setup fee, no lock-in. Starter begins at Rs 799 per month; choose one combo and add more as you grow."
          />
        </Reveal>

        <div className="mt-10 grid gap-4 lg:grid-cols-3">
          <Reveal className="h-full">
            <div className="relative flex h-full flex-col rounded-2xl border border-white/10 bg-ink-800/50 p-6 transition hover:border-white/20">
              <h3 className="font-display text-lg font-semibold text-white">Starter</h3>
              <p className="mt-1 text-[12.5px] text-silver-500">Pick one combo for one business.</p>
              <div className="mt-5 flex items-end gap-1.5">
                <span className="font-display text-4xl font-semibold tracking-tight text-white">
                  {inr(799)}
                </span>
                <span className="pb-1 text-[12px] text-silver-500">/month</span>
              </div>
              <p className="mt-1 text-[10.5px] text-silver-500">Per business | cancel anytime</p>

              <div className="mt-5 space-y-3" role="radiogroup" aria-label="Starter combo options">
                {starterCombos.map((option) => {
                  const active = option.id === combo;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setCombo(option.id)}
                      className={`w-full rounded-xl border p-3 text-left transition ${active ? "border-amber-500/35 bg-amber-500/[0.08]" : "border-white/10 bg-white/[0.03] hover:border-white/20"}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${active ? "text-amber-300" : "text-silver-300"}`}>{option.name}</p>
                        <span className={`grid h-4 w-4 place-items-center rounded-full border ${active ? "border-amber-400 bg-amber-400" : "border-white/20"}`}>
                          {active ? <Check className="h-2.5 w-2.5 text-ink-950" aria-hidden="true" /> : null}
                        </span>
                      </div>
                      <p className="mt-1 text-[12.5px] text-silver-200">{option.items}</p>
                    </button>
                  );
                })}
              </div>
              <p className="mt-4 text-[11px] leading-relaxed text-silver-500">
                Choose one combo at signup. After admin approval, your dashboard shows only the products you bought.
              </p>
              <a
                href={`/signup?plan=starter&product=${encodeURIComponent(selected.product)}`}
                className="mt-6 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-4 text-[13px] font-bold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.07]"
              >
                Buy now
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </Reveal>

          <Reveal delay={0.06} className="h-full">
            <div className="relative flex h-full flex-col rounded-2xl border border-amber-500/40 bg-gradient-to-b from-amber-500/[0.10] to-ink-800/70 p-6 shadow-amber">
              <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-widest text-ink-950">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Most popular
              </span>
              <h3 className="font-display text-lg font-semibold text-white">Growth</h3>
              <p className="mt-1 text-[12.5px] text-silver-500">
                Reviews, rewards, menu and queue - all in one place.
              </p>
              <div className="mt-5 flex items-end gap-1.5">
                <span className="font-display text-4xl font-semibold tracking-tight text-white">
                  Get quote
                </span>
              </div>
              <p className="mt-1 text-[10.5px] text-silver-500">
                Tell us what you need and we will send an exact price.
              </p>
              <ul className="mt-6 flex-1 space-y-2.5">
                {growthFeatures.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-[12.5px] text-silver-300">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
                      <Check className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
              <a
                href="/signup?plan=growth&product=all"
                className="mt-7 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 transition hover:bg-amber-400"
              >
                Buy now
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </Reveal>

          <Reveal delay={0.12} className="h-full">
            <div className="relative flex h-full flex-col rounded-2xl border border-white/10 bg-ink-800/50 p-6 transition hover:border-white/20">
              <h3 className="font-display text-lg font-semibold text-white">Scale</h3>
              <p className="mt-1 text-[12.5px] text-silver-500">
                Built for multi-outlet teams and chains.
              </p>
              <div className="mt-5 flex items-end gap-1.5">
                <span className="font-display text-4xl font-semibold tracking-tight text-white">
                  Custom
                </span>
              </div>
              <p className="mt-1 text-[10.5px] text-silver-500">Multiple outlets | custom pricing</p>
              <ul className="mt-6 flex-1 space-y-2.5">
                {scaleFeatures.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-[12.5px] text-silver-300">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
                      <Check className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
              <a
                href="/contact/scale"
                className="mt-7 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-4 text-[13px] font-bold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.07]"
              >
                Contact us
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </Reveal>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Badge tone="amber">Reply within 1 working day</Badge>
          <Reveal delay={0.1}>
            <p className="text-[11.5px] text-silver-500">
              Prices exclude GST. Starter includes one combo (A or B). After admin approval, the owner dashboard shows only purchased products.
            </p>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}
