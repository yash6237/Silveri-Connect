import { useState } from "react";
import { ArrowRight, Check, Loader2, Send, Sparkles } from "lucide-react";
import { submitLead } from "../lib/app-api";
import { Badge, Reveal, Section, SectionHead } from "./ui";

const inr = (value: number) => `₹${value.toLocaleString("en-IN")}`;

type Requirement = {
  business: string;
  name: string;
  email: string;
  need: string;
};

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

export function Pricing() {
  const [form, setForm] = useState<Requirement>({ business: "", name: "", email: "", need: "" });
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submitGrowth = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!form.email.trim() || !form.business.trim()) {
      setError("Business name aur email daal do, phir bhejenge.");
      return;
    }
    setBusy(true);
    try {
      await submitLead({
        name: form.name || form.business,
        email: form.email,
        phone: "",
        message: `Growth plan request. Business: ${form.business}. Need: ${form.need || "-"}`,
        source: "pricing-growth",
        products: ["ai-review", "qr-menu", "rewards", "waiting-queue"],
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send request. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section id="pricing" ariaLabel="Pricing plans">
      <div className="container-x">
        <Reveal>
          <SectionHead
            align="center"
            eyebrow="Simple pricing"
            title={
              <>
                Starter se shuru karo.{" "}
                <span className="text-silver-400">Jitna chahiye utna add karo.</span>
              </>
            }
            description="Koi setup fee nahi, koi lock-in nahi. Starter ₹799 se shuru, aage jitne modules chahiye utne add karo."
          />
        </Reveal>

        <div className="mt-10 grid gap-4 lg:grid-cols-3">
          {/* Starter */}
          <Reveal className="h-full">
            <div className="relative flex h-full flex-col rounded-2xl border border-white/10 bg-ink-800/50 p-6 transition hover:border-white/20">
              <h3 className="font-display text-lg font-semibold text-white">Starter</h3>
              <p className="mt-1 text-[12.5px] text-silver-500">Ek business ke liye perfect start.</p>
              <div className="mt-5 flex items-end gap-1.5">
                <span className="font-display text-4xl font-semibold tracking-tight text-white">
                  {inr(799)}
                </span>
                <span className="pb-1 text-[12px] text-silver-500">/month</span>
              </div>
              <p className="mt-1 text-[10.5px] text-silver-500">Per business · cancel anytime</p>
              <ul className="mt-6 flex-1 space-y-2.5">
                {[
                  "QR review page",
                  "Digital menu",
                  "Waiting queue basics",
                  "WhatsApp support",
                ].map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-[12.5px] text-silver-300">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
                      <Check className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
              <a
                href="#start"
                className="mt-7 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-4 text-[13px] font-bold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.07]"
              >
                Start now
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </Reveal>

          {/* Growth + requirement form */}
          <Reveal delay={0.06} className="h-full">
            <div className="relative flex h-full flex-col rounded-2xl border border-amber-500/40 bg-gradient-to-b from-amber-500/[0.10] to-ink-800/70 p-6 shadow-amber">
              <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-widest text-ink-950">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Most popular
              </span>
              <h3 className="font-display text-lg font-semibold text-white">Growth</h3>
              <p className="mt-1 text-[12.5px] text-silver-500">
                Review, rewards, menu aur queue — sab ek jagah.
              </p>
              <div className="mt-5 flex items-end gap-1.5">
                <span className="font-display text-4xl font-semibold tracking-tight text-white">
                  Custom
                </span>
              </div>
              <p className="mt-1 text-[10.5px] text-silver-500">
                Batao kya chahiye — hum exact setup + price bhejenge.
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
                href="#growth-form"
                className="mt-7 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 transition hover:bg-amber-400"
              >
                Tell us your needs
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </Reveal>

          {/* Scale */}
          <Reveal delay={0.12} className="h-full">
            <div className="relative flex h-full flex-col rounded-2xl border border-white/10 bg-ink-800/50 p-6 transition hover:border-white/20">
              <h3 className="font-display text-lg font-semibold text-white">Scale</h3>
              <p className="mt-1 text-[12.5px] text-silver-500">Multi-outlet teams aur chains ke liye.</p>
              <div className="mt-5 flex items-end gap-1.5">
                <span className="font-display text-4xl font-semibold tracking-tight text-white">
                  Talk to us
                </span>
              </div>
              <p className="mt-1 text-[10.5px] text-silver-500">Multiple outlets · custom pricing</p>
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
                href="#start"
                className="mt-7 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-4 text-[13px] font-bold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.07]"
              >
                Talk to us
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </Reveal>
        </div>

        {/* Growth requirement form */}
        <Reveal delay={0.1}>
          <div
            id="growth-form"
            className="mt-8 scroll-mt-24 rounded-2xl border border-white/10 bg-ink-800/50 p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Growth plan — batao kya chahiye
                </h3>
                <p className="mt-1 text-[12px] text-silver-500">
                  Waiting queue, review, rewards, digital menu — jo chahiye tick karke bhej do.
                </p>
              </div>
              <Badge tone="amber">Reply within 1 working day</Badge>
            </div>

            {sent ? (
              <p className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2.5 text-[12px] text-emerald-200">
                Mail app khul gaya hoga — bhejte hi hum reply karenge. Agar nahi khula, seedha{" "}
                <a href="mailto:hello@silvericonnect.com" className="font-semibold underline">
                  hello@silvericonnect.com
                </a>{" "}
                par likh do.
              </p>
            ) : (
              <form onSubmit={submitGrowth} className="mt-4 grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    Business name
                  </span>
                  <input
                    value={form.business}
                    onChange={(event) => setForm((f) => ({ ...f, business: event.target.value }))}
                    placeholder="Cafe / salon / store ka naam"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    Your name
                  </span>
                  <input
                    value={form.name}
                    onChange={(event) => setForm((f) => ({ ...f, name: event.target.value }))}
                    placeholder="Aapka naam"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    Email
                  </span>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event) => setForm((f) => ({ ...f, email: event.target.value }))}
                    placeholder="owner@email.com"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    Kya chahiye (why)
                  </span>
                  <input
                    value={form.need}
                    onChange={(event) => setForm((f) => ({ ...f, need: event.target.value }))}
                    placeholder="Waiting queue, review, rewards…"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
                {error ? (
                  <p className="text-[11.5px] text-red-300 sm:col-span-2">{error}</p>
                ) : null}
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-60"
                  >
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Send className="h-3.5 w-3.5" aria-hidden="true" />}
                    {busy ? "Sending..." : sent ? "Request sent" : "Send requirement"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <p className="mt-6 text-center text-[11.5px] text-silver-500">
            Prices exclude GST. Starter ek business ke liye. Cancel or change plans anytime.
          </p>
        </Reveal>
      </div>
    </Section>
  );
}
