import { useEffect, useState } from "react";
import type { PlanFeature, PlanTier } from "./app-api";
import type { PlanPrices } from "./plans";

export type PublicPlan = {
  id: string;
  label: string;
  tier: PlanTier;
  prices: PlanPrices;
  description: string;
  points: string[];
  products: PlanFeature[];
  /** A combination without own points: the points of each of its products. */
  groups?: Array<{ product: PlanFeature; points: string[] }>;
};

export const PRODUCT_NAME: Record<PlanFeature, string> = {
  review: "QR Review",
  menu: "Digital Menu",
  queue: "Waiting Queue",
  rewards: "Digital Rewards",
};

let request: Promise<PublicPlan[]> | null = null;

async function fetchPlans(): Promise<PublicPlan[]> {
  const res = await fetch("/api/public/plans");
  if (!res.ok) throw new Error("Could not load prices.");
  return ((await res.json()) as { plans: PublicPlan[] }).plans;
}

/** Plans from the admin catalogue. One request per page load, shared by every section. */
export function usePublicPlans(): { plans: PublicPlan[]; loading: boolean; error: string } {
  const [state, setState] = useState({ plans: [] as PublicPlan[], loading: true, error: "" });
  useEffect(() => {
    let current = true;
    request ??= fetchPlans();
    request
      .then((plans) => current && setState({ plans, loading: false, error: "" }))
      .catch(() => {
        request = null;
        if (current) setState({ plans: [], loading: false, error: "Could not load prices. Please refresh the page." });
      });
    return () => {
      current = false;
    };
  }, []);
  return state;
}

/** "Starter - QR Review" reads as "QR Review" inside the Starter box. */
export function shortPlanName(plan: { label: string }): string {
  return plan.label.replace(/^(starter|growth|scale)\s*[-–—]\s*/i, "");
}
