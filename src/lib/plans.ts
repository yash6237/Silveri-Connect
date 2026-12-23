import type { PlanOption } from "./app-api";

export type PlanDuration = "monthly" | "quarterly" | "halfYearly" | "yearly";
export type PlanPrices = Record<PlanDuration, number | null>;

export const PLAN_DURATIONS: Array<{ key: PlanDuration; label: string; months: number }> = [
  { key: "monthly", label: "Monthly", months: 1 },
  { key: "quarterly", label: "Quarterly", months: 3 },
  { key: "halfYearly", label: "Half-yearly", months: 6 },
  { key: "yearly", label: "Yearly", months: 12 },
];

export const NO_PRICES: PlanPrices = { monthly: null, quarterly: null, halfYearly: null, yearly: null };

export type PlanOffer = { duration: PlanDuration; label: string; months: number; price: number };

/** Durations a plan is really sold for. A missing price means "not offered". */
export function planOffers(plan: { prices?: PlanPrices }): PlanOffer[] {
  return PLAN_DURATIONS.flatMap(({ key, label, months }) => {
    const price = plan.prices?.[key];
    return price ? [{ duration: key, label, months, price }] : [];
  });
}

export type PlanChoice = { plan: string; duration: PlanDuration | ""; months: number; price: number };

/** One selectable row per plan and duration; other lengths keep a single row. */
export function planChoices(plan: PlanOption): Array<PlanChoice & { text: string }> {
  const offers = planOffers(plan);
  if (!offers.length) {
    return [
      {
        plan: plan.id,
        duration: "",
        months: plan.months,
        price: plan.price,
        text: `${plan.label} · ${plan.price ? `${plan.months} mo · ₹${plan.price.toLocaleString("en-IN")}` : "no price set"}`,
      },
    ];
  }
  return offers.map((offer) => ({
    plan: plan.id,
    duration: offer.duration,
    months: offer.months,
    price: offer.price,
    text: `${plan.label} · ${offer.label} · ₹${offer.price.toLocaleString("en-IN")}`,
  }));
}

export function planMonths(plans: PlanOption[], id: string, duration: string): number {
  return (
    PLAN_DURATIONS.find((item) => item.key === duration)?.months ??
    plans.find((item) => item.id === id)?.months ??
    0
  );
}
