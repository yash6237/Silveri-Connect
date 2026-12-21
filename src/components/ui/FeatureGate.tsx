import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import {
  PRODUCT_LABEL,
  businessFromScope,
  can,
  normaliseProduct,
  type ClientScope,
  type EntitlementAction,
  type ProductKey,
} from "../../lib/entitlements";

/** The locked state is deliberately honest: the feature is not bought. */
export function LockedState({
  product,
  compact = false,
}: {
  product: string;
  compact?: boolean;
}) {
  const label = PRODUCT_LABEL[normaliseProduct(product) as ProductKey] || "This feature";
  return (
    <div
      className={
        compact
          ? "flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11px] text-silver-400"
          : "rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center"
      }
    >
      <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
      <span>
        {label} is not available. Ask the business to upgrade.
      </span>
    </div>
  );
}

/**
 * Uses the shared entitlement engine, not a local copy of the product map.
 * `scope` is the scope the console/preview already computed from the API.
 */
export function FeatureGate({
  product,
  scope,
  action = "view",
  children,
  fallback,
}: {
  product: string;
  scope: ClientScope;
  action?: EntitlementAction;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  if (can(businessFromScope(scope), "client", product, action)) return <>{children}</>;
  return fallback ?? <LockedState product={product} compact />;
}
