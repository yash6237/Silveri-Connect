import { useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { PRODUCT_NAME, shortPlanName, usePublicPlans, type PublicPlan } from "../lib/public-plans";
import { PlanPrice, PointList } from "./PlanPrice";
import { Reveal, Section, SectionHead } from "./ui";

/** Starter, Growth and Scale side by side. Names, points and prices come from the admin catalogue. */
export function Pricing() {
  const { plans, loading, error } = usePublicPlans();
  const tier = (name: string) => plans.filter((plan) => plan.tier === name);
  const scale = tier("scale")[0];

  return (
    <Section id="pricing" ariaLabel="Pricing plans">
      <div className="container-x">
        <Reveal>
          <SectionHead
            align="center"
            eyebrow="Simple pricing"
            title="Packages with dashboard"
            description="Starter is one product. Growth is a combination. Scale is made for you."
          />
        </Reveal>

        {error ? (
          <p role="alert" className="mt-8 text-center text-[13px] text-red-300">{error}</p>
        ) : null}

        <div className="mt-10 grid items-stretch gap-4 lg:grid-cols-3">
          <PlanBox
            title="Starter"
            note="One product with an owner dashboard."
            chooseLabel="Choose a product"
            plans={tier("starter")}
            loading={loading}
          />
          <PlanBox
            title="Growth"
            note="Two or more products in one dashboard."
            chooseLabel="Choose a combination"
            plans={tier("growth")}
            loading={loading}
            highlight
          />
          <Box title="Scale" note={scale?.description || "Tell us what you need and we will build that plan for you."}>
            <div className="mt-5 flex-1">
              {loading ? <Loading /> : <PointList points={scale?.points || []} />}
            </div>
            <div className="mt-6 border-t border-white/10 pt-5">
              <p className="text-2xl font-semibold text-white">Contact us</p>
              <a
                href="/contact/scale"
                className="mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.03] px-5 text-[13.5px] font-bold text-silver-200 transition hover:border-white/30 hover:bg-white/[0.07]"
              >
                Talk to us <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </Box>
        </div>

        <p className="mt-6 text-center text-[12px] text-silver-500">
          Prices exclude GST. Your account starts after our team approves it.
        </p>
      </div>
    </Section>
  );
}

function PlanBox({
  title,
  note,
  chooseLabel,
  plans,
  loading,
  highlight,
}: {
  title: string;
  note: string;
  chooseLabel: string;
  plans: PublicPlan[];
  loading: boolean;
  highlight?: boolean;
}) {
  const [chosenId, setChosenId] = useState("");
  const plan = plans.find((item) => item.id === chosenId) ?? plans[0];
  return (
    <Box title={title} note={plan?.description || note} highlight={highlight}>
      {plan ? (
        <>
          <label className="mt-5 block">
            <span className="text-[11.5px] font-semibold text-silver-400">{chooseLabel}</span>
            <select
              value={plan.id}
              onChange={(event) => setChosenId(event.target.value)}
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-white/15 bg-ink-900 px-3 text-[13px] font-semibold text-white focus:border-amber-500/60 focus:outline-none"
            >
              {plans.map((item) => (
                <option key={item.id} value={item.id}>{shortPlanName(item)}</option>
              ))}
            </select>
          </label>
          <div className="mt-5 flex-1 space-y-4" aria-live="polite">
            {plan.groups?.length ? (
              plan.groups.map((group) => (
                <div key={group.product}>
                  <h4 className="mb-1.5 text-[12.5px] font-semibold text-white">{PRODUCT_NAME[group.product]}</h4>
                  <PointList points={group.points} />
                </div>
              ))
            ) : (
              <PointList points={plan.points} />
            )}
          </div>
          <div className="mt-6 border-t border-white/10 pt-5">
            <PlanPrice plan={plan} />
          </div>
        </>
      ) : (
        <div className="mt-5 flex-1">
          {loading ? <Loading /> : <p className="text-[12.5px] text-silver-500">No plan is available right now.</p>}
        </div>
      )}
    </Box>
  );
}

function Box({ title, note, highlight, children }: { title: string; note: string; highlight?: boolean; children: ReactNode }) {
  return (
    <div
      className={`flex min-w-0 flex-col rounded-2xl border p-5 sm:p-6 ${
        highlight ? "border-amber-500/40 bg-amber-500/[0.06]" : "border-white/10 bg-ink-800/50"
      }`}
    >
      <h3 className="font-display text-xl font-semibold text-white">{title}</h3>
      <p className="mt-1 text-[12.5px] leading-relaxed text-silver-400">{note}</p>
      {children}
    </div>
  );
}

function Loading() {
  return (
    <div className="space-y-2.5" aria-label="Loading">
      {[0, 1, 2, 3].map((key) => (
        <div key={key} className="h-4 animate-pulse rounded bg-white/5" />
      ))}
    </div>
  );
}
