import { ArrowRight, Check, Sparkles } from "lucide-react";
import { useState } from "react";
import { Badge, Reveal, Section, SectionHead } from "./ui";

type ProductId = "review" | "menu" | "queue" | "reward";

const productNames: Record<ProductId, string> = {
  review: "QR Review",
  menu: "Digital Menu",
  queue: "Waiting Queue",
  reward: "Digital Reward",
};

const starterFeatures: Record<ProductId, string[]> = {
  review: [
    "QR review page",
    "AI-assisted review draft (frozen flow)",
    "Owner review dashboard",
    "Basic scan/rating insights",
  ],
  menu: [
    "QR digital menu page",
    "Owner menu editor",
    "Mobile-friendly browsing",
    "Menu scan insights",
  ],
  queue: [
    "Customer login + token",
    "Live queue position for customer",
    "Staff queue console",
    "Daily token history",
  ],
  reward: [
    "Customer reward claim",
    "OTP verification (SMS or WhatsApp)",
    "Client approval before reward release",
    "Points wallet (no expiry)",
  ],
};

const starters: { id: ProductId; price: number }[] = [
  { id: "review", price: 799 },
  { id: "menu", price: 699 },
  { id: "queue", price: 999 },
  { id: "reward", price: 899 },
];

const growthCombos: { id: string; products: ProductId[] }[] = [
  { id: "review-menu", products: ["review", "menu"] },
  { id: "review-queue", products: ["review", "queue"] },
  { id: "review-reward", products: ["review", "reward"] },
  { id: "menu-queue", products: ["menu", "queue"] },
  { id: "menu-reward", products: ["menu", "reward"] },
  { id: "queue-reward", products: ["queue", "reward"] },
  { id: "review-menu-queue", products: ["review", "menu", "queue"] },
  { id: "review-menu-reward", products: ["review", "menu", "reward"] },
  { id: "review-queue-reward", products: ["review", "queue", "reward"] },
  { id: "all", products: ["review", "menu", "queue", "reward"] },
];

const scaleFeatures = [
  "Choose any product combination",
  "Custom limits (scans/month, staff logins, outlets, QR codes)",
  "Custom branding (logo, colours, business name)",
  "Custom client dashboard tabs and reports",
  "Custom 4-digit login scopes and landing screens",
  "Custom user-facing page set/order",
  "Custom support and onboarding",
  "Multi-outlet / multi-branch (if requested)",
];

const inr = (value: number) => `Rs ${value.toLocaleString("en-IN")}`;

function TickList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2 text-[12px] leading-relaxed text-silver-300">
          <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
            <Check className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
          </span>
          {item}
        </li>
      ))}
    </ul>
  );
}

function StarterCard({
  option,
  active,
  onSelect,
}: {
  option: (typeof starters)[number];
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onSelect}
      className={`flex h-full flex-col rounded-xl border p-4 text-left transition ${
        active ? "border-amber-500/35 bg-amber-500/[0.08]" : "border-white/10 bg-white/[0.03] hover:border-white/20"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={`text-[12.5px] font-semibold ${active ? "text-amber-300" : "text-white"}`}>
          {productNames[option.id]}
        </p>
        <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${active ? "border-amber-400 bg-amber-400" : "border-white/20"}`}>
          {active ? <Check className="h-2.5 w-2.5 text-ink-950" aria-hidden="true" /> : null}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-silver-500">From {inr(option.price)}/month</p>
      <div className="mt-3">
        <TickList items={starterFeatures[option.id]} />
      </div>
    </button>
  );
}

export function Pricing() {
  const [starter, setStarter] = useState<ProductId>("review");

  return (
    <Section id="pricing" ariaLabel="Pricing plans">
      <div className="container-x">
        <Reveal>
          <SectionHead
            align="center"
            eyebrow="Simple pricing"
            title={
              <>
                Start with one product.{" "}
                <span className="text-silver-400">Add only what you need.</span>
              </>
            }
            description="No setup fee, no lock-in. Starter is exactly one product; Growth is a combination; Scale is fully custom."
          />
        </Reveal>

        <Reveal className="mt-10">
          <div className="rounded-2xl border border-white/10 bg-ink-800/50 p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">Starter — Pick one product</h3>
                <p className="mt-1 text-[12.5px] text-silver-500">
                  One product, one business. Buying another requires an upgrade.
                </p>
              </div>
              <Badge tone="silver">4 single-product choices</Badge>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="Starter product options">
              {starters.map((option) => (
                <StarterCard
                  key={option.id}
                  option={option}
                  active={option.id === starter}
                  onSelect={() => setStarter(option.id)}
                />
              ))}
            </div>
            <a
              href={`/signup?plan=starter&product=${starter}`}
              className="mt-5 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-5 text-[13px] font-bold text-ink-950 transition hover:bg-amber-400"
            >
              Buy {productNames[starter]}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </Reveal>

        <Reveal delay={0.05} className="mt-5">
          <div className="relative rounded-2xl border border-amber-500/40 bg-gradient-to-b from-amber-500/[0.10] to-ink-800/70 p-5 shadow-amber sm:p-6">
            <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-widest text-ink-950">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Combination products
            </span>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">Growth — Combination products</h3>
                <p className="mt-1 text-[12.5px] text-silver-500">
                  Pick two, three or four. Only the modules you pick appear for your client team and your customers.
                </p>
              </div>
              <Badge tone="amber">Get quote</Badge>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {growthCombos.map((combo) => (
                <div key={combo.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="text-[12.5px] font-semibold leading-snug text-white">
                    {combo.products.map((id) => productNames[id]).join(" + ")}
                  </p>
                  <div className="mt-3">
                    <TickList items={combo.products.map((id) => productNames[id])} />
                  </div>
                  <a
                    href={`/signup?plan=growth&product=${combo.id}`}
                    className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 text-[11.5px] font-semibold text-amber-200 transition hover:bg-amber-500/20"
                  >
                    Choose combo
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.1} className="mt-5">
          <div className="rounded-2xl border border-white/10 bg-ink-800/50 p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">Scale — Anything you want, your way</h3>
                <p className="mt-1 text-[12.5px] text-silver-500">
                  Tell us exactly what you need and we will build that plan for you.
                </p>
              </div>
              <Badge tone="silver">Custom</Badge>
            </div>
            <div className="mt-5 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <TickList items={scaleFeatures} />
            </div>
            <a
              href="/contact/scale"
              className="mt-5 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-5 text-[13px] font-bold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.07]"
            >
              Talk to us
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </Reveal>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Badge tone="amber">Reply within 1 working day</Badge>
          <Reveal delay={0.12}>
            <p className="text-[11.5px] text-silver-500">
              Prices exclude GST. Starter is exactly one product. Growth gives only the selected combination. Downgrades keep your history and lock features that are no longer in your plan.
            </p>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}
