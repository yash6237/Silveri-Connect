import { useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { planOffers, type PlanDuration } from "../lib/plans";
import type { PublicPlan } from "../lib/public-plans";

export const inr = (value: number) => `Rs ${value.toLocaleString("en-IN")}`;

export function PointList({ points, missing = [] }: { points: string[]; missing?: string[] }) {
  return (
    <ul className="space-y-2">
      {points.map((point) => (
        <li key={point} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-silver-300">
          <Check className="mt-1 h-3 w-3 shrink-0 text-emerald-400" aria-hidden="true" />
          <span><span className="sr-only">Included: </span>{point}</span>
        </li>
      ))}
      {missing.map((point) => (
        <li key={point} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-silver-500">
          <X className="mt-1 h-3 w-3 shrink-0 text-red-400" aria-hidden="true" />
          <span><span className="sr-only">Not included: </span>{point}</span>
        </li>
      ))}
    </ul>
  );
}

/** Duration choice, live price, saving and the link to sign-up for one plan. */
export function PlanPrice({ plan, onLeave }: { plan: PublicPlan; onLeave?: () => void }) {
  const offers = planOffers(plan);
  const [chosen, setChosen] = useState<PlanDuration>("monthly");
  const offer = offers.find((item) => item.duration === chosen) ?? offers[0];
  if (!offer) {
    return (
      <div>
        <p className="text-lg font-semibold text-white">Price on request</p>
        <a href="/#start" onClick={onLeave} className={BUTTON}>
          Contact us <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    );
  }
  // Only a real saving against paying monthly is ever shown.
  const monthly = plan.prices.monthly;
  const saving = monthly ? monthly * offer.months - offer.price : 0;
  return (
    <div>
      <fieldset>
        <legend className="text-[11.5px] font-semibold text-silver-400">Choose duration</legend>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {offers.map((item) => (
            <label
              key={item.duration}
              className={`flex min-h-[40px] cursor-pointer items-center rounded-lg border px-3 text-[12px] font-semibold transition focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-amber-400 ${
                item.duration === offer.duration
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                  : "border-white/10 text-silver-300 hover:border-white/25"
              }`}
            >
              <input
                type="radio"
                name={`duration-${plan.id}`}
                className="sr-only"
                checked={item.duration === offer.duration}
                onChange={() => setChosen(item.duration)}
              />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-3 text-2xl font-semibold text-white" aria-live="polite">
        {inr(offer.price)}{" "}
        <span className="text-[12.5px] font-normal text-silver-400">
          for {offer.months === 1 ? "1 month" : `${offer.months} months`}
        </span>
      </p>
      {saving > 0 && offer.months > 1 ? (
        <p className="mt-0.5 text-[12.5px] font-semibold text-emerald-400">You save {inr(saving)}</p>
      ) : null}
      <a href={`/signup?plan=${encodeURIComponent(plan.id)}&duration=${offer.duration}`} onClick={onLeave} className={BUTTON}>
        Continue <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </a>
    </div>
  );
}

const BUTTON =
  "mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-5 text-[13.5px] font-bold text-ink-950 transition hover:bg-amber-400";
